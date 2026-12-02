import AppKit
import UniformTypeIdentifiers
import WebKit

@MainActor
final class DesktopData: NSObject, WKScriptMessageHandlerWithReply {
    private static let keys: Set<String> = ["linky-language", "linky-relationships", "linky-theme"]
    private let file: URL
    private let testBackupDirectory: URL?
    private var values: [String: String] = [:]
    private var choosingFile = false
    private(set) var needsRecovery = false

    weak var window: NSWindow?

    init(directory: URL, testBackupDirectory: URL? = nil) throws {
        self.testBackupDirectory = testBackupDirectory
        file = directory.appendingPathComponent("state.json")
        let data: Data
        do {
            data = try Data(contentsOf: file)
        } catch let error as CocoaError where error.code == .fileReadNoSuchFile || error.code == .fileNoSuchFile {
            return
        }

        do {
            values = try JSONDecoder().decode([String: String].self, from: data)
            if let graph = values["linky-relationships"] {
                let snapshot = try JSONSerialization.jsonObject(with: Data(graph.utf8)) as? [String: Any]
                let state = snapshot?["state"] as? [String: Any]
                needsRecovery = state?["people"] as? [[String: Any]] == nil
            }
        } catch {
            needsRecovery = true
        }
        if needsRecovery { values = [:] }
    }

    func showRecoveryNotice() {
        guard needsRecovery, let window else { return }
        let alert = NSAlert()
        alert.messageText = "Linky could not read the saved graph"
        alert.informativeText = "The original file is intact. Open Settings and restore a JSON backup to resume saving."
        alert.beginSheetModal(for: window)
    }

    func attach(to controller: WKUserContentController) throws {
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        let bootstrap: [String: Any] = ["version": version, "values": values, "recovery": needsRecovery]
        let payload = try JSONSerialization.data(withJSONObject: bootstrap)
        let script = "window.linkyDesktop = " + String(decoding: payload, as: UTF8.self) + ";"
        controller.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.addScriptMessageHandler(self, contentWorld: .page, name: "linkyDesktop")
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        let origin = message.frameInfo.request.url
        guard message.frameInfo.isMainFrame,
              origin?.scheme == BundleAssets.home.scheme, origin?.host == BundleAssets.home.host,
              let request = message.body as? [String: Any], let action = request["action"] as? String else {
            replyHandler(nil, "Invalid Linky request.")
            return
        }

        switch action {
        case "set":
            saveValue(request, reply: replyHandler)
        case "openBackup":
            chooseBackup(reply: replyHandler)
        case "saveBackup":
            guard let contents = request["contents"] as? String else {
                replyHandler(nil, "Missing backup contents.")
                return
            }
            exportBackup(contents, reply: replyHandler)
        default:
            replyHandler(nil, "Unknown Linky request.")
        }
    }

    private func saveValue(_ request: [String: Any], reply: (Any?, String?) -> Void) {
        guard let key = request["key"] as? String, Self.keys.contains(key),
              let value = request["value"], value is String || value is NSNull else {
            reply(nil, "Invalid Linky storage key or value.")
            return
        }

        do {
            if needsRecovery {
                guard key == "linky-relationships", request["silent"] as? Bool == true, value is String else {
                    reply(nil, "Restore a backup to resume saving.")
                    return
                }
                let recovered = file.deletingLastPathComponent()
                    .appendingPathComponent("state-unreadable-" + UUID().uuidString + ".json")
                try FileManager.default.copyItem(at: file, to: recovered)
            }
            var next = values
            next[key] = value as? String
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONEncoder().encode(next).write(to: file, options: .atomic)
            values = next
            needsRecovery = false
            reply(true, nil)
        } catch {
            reply(nil, "Linky could not save its data.")
            if request["silent"] as? Bool != true, let window, window.attachedSheet == nil {
                let alert = NSAlert(error: error)
                alert.messageText = "Linky could not save its data"
                alert.beginSheetModal(for: window)
            }
        }
    }

    private func chooseBackup(reply: @escaping (Any?, String?) -> Void) {
        if let testBackupDirectory {
            readBackup(at: testBackupDirectory.appendingPathComponent("import.json"), reply: reply)
            return
        }
        guard let window, !choosingFile else {
            reply(NSNull(), nil)
            return
        }
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        choosingFile = true
        panel.beginSheetModal(for: window) { response in
            self.choosingFile = false
            guard response == .OK, let url = panel.url else {
                reply(NSNull(), nil)
                return
            }
            self.readBackup(at: url, reply: reply)
        }
    }

    private func readBackup(at url: URL, reply: (Any?, String?) -> Void) {
        do {
            let text = try String(contentsOf: url, encoding: .utf8)
            reply(["name": url.lastPathComponent, "contents": text], nil)
        } catch {
            reply(nil, "Linky could not read the backup.")
        }
    }

    private func exportBackup(_ contents: String, reply: @escaping (Any?, String?) -> Void) {
        if let testBackupDirectory {
            writeBackup(contents, to: testBackupDirectory.appendingPathComponent("export.json"), reply: reply)
            return
        }
        guard let window, !choosingFile else {
            reply(false, nil)
            return
        }
        let panel = NSSavePanel()
        panel.allowedContentTypes = [.json]
        panel.nameFieldStringValue = "linky-backup.json"
        choosingFile = true
        panel.beginSheetModal(for: window) { response in
            self.choosingFile = false
            guard response == .OK, let url = panel.url else {
                reply(false, nil)
                return
            }
            self.writeBackup(contents, to: url, reply: reply)
        }
    }

    private func writeBackup(_ contents: String, to url: URL, reply: (Any?, String?) -> Void) {
        do {
            try contents.write(to: url, atomically: true, encoding: .utf8)
            reply(true, nil)
        } catch {
            reply(nil, "Linky could not write the backup.")
        }
    }
}
