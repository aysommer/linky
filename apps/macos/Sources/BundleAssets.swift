import Foundation
import UniformTypeIdentifiers
import WebKit

final class BundleAssets: NSObject, WKURLSchemeHandler {
    static let home = URL(string: "linky://app/index.html")!
    private let root: URL

    init(root: URL) {
        self.root = root.resolvingSymlinksInPath()
    }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        do {
            guard let url = task.request.url, url.scheme == Self.home.scheme, url.host == Self.home.host,
                  task.request.httpMethod == "GET" else {
                throw URLError(.badURL)
            }

            let path = url.path == "/" ? "index.html" : String(url.path.dropFirst())
            let file = root.appendingPathComponent(path).standardizedFileURL.resolvingSymlinksInPath()
            guard file.path.hasPrefix(root.path + "/") else {
                throw URLError(.fileDoesNotExist)
            }

            let content = try Data(contentsOf: file)
            let mime = mimeType(for: file.pathExtension)
            var headers = ["Content-Type": mime, "Access-Control-Allow-Origin": "*"]
            if file.pathExtension == "html" {
                headers["Content-Security-Policy"] = """
                    default-src 'none'; script-src linky:; style-src linky: 'unsafe-inline';                     font-src linky:; img-src linky: data:; base-uri 'none'; form-action 'none'
                    """
            }
            guard let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers) else {
                throw URLError(.badServerResponse)
            }

            task.didReceive(response)
            task.didReceive(content)
            task.didFinish()
        } catch {
            task.didFailWithError(error)
        }
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {
        // Requests complete synchronously on the WebKit delegate thread.
    }

    private func mimeType(for suffix: String) -> String {
        switch suffix {
        case "html": return "text/html; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "woff2": return "font/woff2"
        default: return UTType(filenameExtension: suffix)?.preferredMIMEType ?? "application/octet-stream"
        }
    }
}
