import AppKit
import CoreText
import Darwin
import SwiftUI

@main
@MainActor
struct Linky {
    static func main() {
        let application = NSApplication.shared
        let delegate = LinkyDelegate()
        application.delegate = delegate
        application.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { application.run() }
    }
}

@MainActor
final class LinkyDelegate: NSObject, NSApplicationDelegate {
    private var window: NSWindow?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let reopen = CommandLine.arguments.contains("--smoke-reopen")
        let smoke = reopen || CommandLine.arguments.contains("--smoke-test")
        do {
            let directory: URL
            if smoke {
                directory = ProcessInfo.processInfo.environment["LINKY_SMOKE_DIRECTORY"]
                    .map { URL(fileURLWithPath: $0, isDirectory: true) }
                    ?? FileManager.default.temporaryDirectory.appendingPathComponent("Linky-" + UUID().uuidString)
            } else {
                directory = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                    appropriateFor: nil, create: true).appendingPathComponent("Linky", isDirectory: true)
            }
            var data = try DesktopData(directory: directory)
            if let font = Bundle.main.url(forResource: "Geist", withExtension: "ttf") {
                CTFontManagerRegisterFontsForURL(font as CFURL, .process, nil)
            }
            let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1120, height: 760),
                styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
            window.title = "Linky"
            window.contentMinSize = NSSize(width: 320, height: 360)
            window.contentView = NSHostingView(rootView: MainView(data: data))
            window.center()
            self.window = window
            installMenu()
            window.makeKeyAndOrderFront(nil)
            NSApp.activate()
            if smoke {
                try runSmoke(&data, directory: directory, reopen: reopen)
                window.contentView?.layoutSubtreeIfNeeded()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { exit(EXIT_SUCCESS) }
            }
        } catch {
            if smoke {
                FileHandle.standardError.write(Data(("Linky smoke test failed: \(error)\n").utf8))
                exit(EXIT_FAILURE)
            }
            let alert = NSAlert(error: error)
            alert.messageText = "Linky could not read its saved data"
            alert.runModal()
            NSApp.terminate(nil)
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    private func installMenu() {
        let main = NSMenu()
        let appItem = NSMenuItem()
        main.addItem(appItem)
        let app = NSMenu()
        app.addItem(withTitle: "Quit Linky", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = app

        let editItem = NSMenuItem()
        main.addItem(editItem)
        let edit = NSMenu(title: "Edit")
        for (title, action, key) in [
            ("Undo", "undo:", "z"), ("Cut", "cut:", "x"), ("Copy", "copy:", "c"),
            ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a"),
        ] {
            edit.addItem(withTitle: title, action: Selector(action), keyEquivalent: key)
        }
        editItem.submenu = edit
        NSApp.mainMenu = main
    }

    private func runSmoke(_ data: inout DesktopData, directory: URL, reopen: Bool) throws {
        if reopen {
            guard data.people.count == 3, data.language == "ru", data.theme == "dark" else {
                throw DataIssue("Could not reopen the legacy desktop state.")
            }
            let fixture = try Backup.read(Data(contentsOf: directory.appendingPathComponent("import.json")))
            try data.save(people: fixture.people, language: data.language, theme: data.theme, restoring: true)
            try data.backup().write(to: directory.appendingPathComponent("export.json"), options: .atomic)
        } else {
            let parent = Person(id: "father", displayName: "Father", category: .relative, kinshipType: "Father")
            let elder = Person(id: "grandfather", displayName: "Grandfather", category: .relative,
                               kinshipType: "Grandfather", lineageViaId: parent.id)
            let friend = Person(id: "friend", displayName: "Friend", category: .friend, meetingYear: 2005)
            let graph = GraphLayout(people: [parent, elder], family: true)
            let social = GraphLayout(people: [friend], family: false)
            guard graph.cards.count == 3, graph.cards[2].center.y < graph.cards[1].center.y,
                  graph.routes.count == 2, graph.routes.allSatisfy({ !$0.dashed }),
                  social.cards.count == 2, social.routes.count == 1 else {
                throw DataIssue("Unexpected native graph layout.")
            }
            try data.save(people: [parent, elder, friend], language: "ru", theme: "dark")
        }
    }
}
