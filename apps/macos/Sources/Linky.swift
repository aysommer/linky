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
    private let smokeTest = CommandLine.arguments.contains("--smoke-test")

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let resources = Bundle.main.resourceURL else {
            reportFailure("Linky could not locate its application resources.")
            return
        }

        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(BundleAssets(root: resources.appendingPathComponent("Web")), forURLScheme: "linky")
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1120, height: 760),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Linky"
        window.contentView = webView
        window.center()
        self.window = window
        installMenu()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate()
        webView.load(URLRequest(url: BundleAssets.home))

        if smokeTest {
            DispatchQueue.main.asyncAfter(deadline: .now() + 25) {
                self.reportFailure("The offline graph did not render in time.")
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
        if smokeTest { waitForGraph(in: webView) }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        reportFailure(error.localizedDescription)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        reportFailure(error.localizedDescription)
    }

    private func waitForGraph(in webView: WKWebView) {
        webView.evaluateJavaScript("""
            Boolean(document.querySelector('.relationship-card-me')?.textContent?.trim())
            && performance.getEntriesByType('resource').every(entry => entry.name.startsWith('linky://app/'))
            """) { result, error in
            if (result as? Bool) == true {
                print("Rendered the Linky graph from bundled assets.")
                exit(EXIT_SUCCESS)
            } else if let error {
                self.reportFailure(error.localizedDescription)
            } else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                    self.waitForGraph(in: webView)
                }
            }
        }
    }

    private func installMenu() {
        let menu = NSMenu()
        let applicationItem = NSMenuItem()
        let applicationMenu = NSMenu()
        applicationMenu.addItem(withTitle: "Quit Linky", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        applicationItem.submenu = applicationMenu
        menu.addItem(applicationItem)
        NSApp.mainMenu = menu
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
