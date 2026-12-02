import AppKit
import Darwin
import WebKit

@main
@MainActor
struct Linky {
    static func main() {
        let application = NSApplication.shared
        let delegate = LinkyDelegate()
        application.delegate = delegate
        application.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) {
            application.run()
        }
    }
}

@MainActor
final class LinkyDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    private var window: NSWindow?
    private let smokeReopen = CommandLine.arguments.contains("--smoke-reopen")
    private var smokeTest: Bool { smokeReopen || CommandLine.arguments.contains("--smoke-test") }

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let resources = Bundle.main.resourceURL else {
            reportFailure("Linky could not locate its application resources.")
            return
        }

        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(BundleAssets(root: resources.appendingPathComponent("Web")), forURLScheme: "linky")
        let desktopData: DesktopData
        do {
            let directory: URL
            if smokeTest {
                configuration.websiteDataStore = .nonPersistent()
                directory = ProcessInfo.processInfo.environment["LINKY_SMOKE_DIRECTORY"]
                    .map { URL(fileURLWithPath: $0, isDirectory: true) }
                    ?? FileManager.default.temporaryDirectory.appendingPathComponent("Linky-" + UUID().uuidString)
            } else {
                directory = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                    appropriateFor: nil, create: true).appendingPathComponent("Linky", isDirectory: true)
            }
            desktopData = try DesktopData(directory: directory, testBackupDirectory: smokeReopen ? directory : nil)
            try desktopData.attach(to: configuration.userContentController)
        } catch {
            reportFailure("Linky could not read its saved data. " + error.localizedDescription)
            return
        }
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1120, height: 760),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Linky"
        window.contentMinSize = NSSize(width: 320, height: 320)
        window.contentView = webView
        window.center()
        self.window = window
        desktopData.window = window
        installMenu()
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(webView)
        NSApp.activate()
        webView.load(URLRequest(url: BundleAssets.home))
        desktopData.showRecoveryNotice()

        if smokeTest {
            DispatchQueue.main.asyncAfter(deadline: .now() + 25) {
                self.reportFailure("The offline graph checks did not finish in time.")
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        decisionHandler(url?.scheme == BundleAssets.home.scheme && url?.host == BundleAssets.home.host ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard smokeTest else { return }
        Task { @MainActor in
            do {
                if smokeReopen {
                    try await GraphSmokeTest.verifyReopened(in: webView)
                    try await GraphSmokeTest.verifyCompactLayout(in: webView)
                    print("Verified saved data, backup replacement, and compact settings after relaunch.")
                } else {
                    try await GraphSmokeTest.run(in: webView)
                    print("Verified the offline graph, keyboard menu, focus, editing, and deletion.")
                }
                exit(EXIT_SUCCESS)
            } catch {
                let details = (error as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String
                reportFailure(details ?? error.localizedDescription)
            }
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        reportFailure(error.localizedDescription)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        reportFailure(error.localizedDescription)
    }

    private func installMenu() {
        let menu = NSMenu()
        let applicationItem = NSMenuItem()
        let applicationMenu = NSMenu()
        applicationMenu.addItem(withTitle: "Quit Linky", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        applicationItem.submenu = applicationMenu
        menu.addItem(applicationItem)
        let editItem = NSMenuItem(title: "Edit", action: nil, keyEquivalent: "")
        let edit = NSMenu(title: "Edit")
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = edit
        menu.addItem(editItem)

        let viewItem = NSMenuItem(title: "View", action: nil, keyEquivalent: "")
        let view = NSMenu(title: "View")
        let zoomInItem = view.addItem(withTitle: "Zoom In", action: #selector(zoomIn), keyEquivalent: "+")
        let zoomOutItem = view.addItem(withTitle: "Zoom Out", action: #selector(zoomOut), keyEquivalent: "-")
        let resetItem = view.addItem(withTitle: "Actual Size", action: #selector(resetZoom), keyEquivalent: "0")
        for item in [zoomInItem, zoomOutItem, resetItem] { item.target = self }
        viewItem.submenu = view
        menu.addItem(viewItem)

        let windowItem = NSMenuItem(title: "Window", action: nil, keyEquivalent: "")
        let windows = NSMenu(title: "Window")
        windows.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windows.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowItem.submenu = windows
        menu.addItem(windowItem)
        NSApp.windowsMenu = windows
        NSApp.mainMenu = menu
    }

    @objc private func zoomIn() {
        guard let view = window?.contentView as? WKWebView else { return }
        view.pageZoom = min(view.pageZoom * 1.2, 2)
    }

    @objc private func zoomOut() {
        guard let view = window?.contentView as? WKWebView else { return }
        view.pageZoom = max(view.pageZoom / 1.2, 0.75)
    }

    @objc private func resetZoom() {
        (window?.contentView as? WKWebView)?.pageZoom = 1
    }

    private func reportFailure(_ message: String) {
        if smokeTest {
            FileHandle.standardError.write(Data((message + "\n").utf8))
            exit(EXIT_FAILURE)
        }
        let alert = NSAlert()
        alert.messageText = "Linky could not open"
        alert.informativeText = message
        alert.runModal()
        NSApp.terminate(nil)
    }
}
