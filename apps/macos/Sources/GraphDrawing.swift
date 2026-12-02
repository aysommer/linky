import AppKit
import SwiftUI

struct GraphDrawing: NSViewRepresentable {
    let routes: [GraphRoute]
    let colors: LinkyColors
    let origin: CGPoint
    let scale: CGFloat

    func makeNSView(context: Context) -> DrawingView { DrawingView() }

    func updateNSView(_ view: DrawingView, context: Context) {
        view.drawing = self
        view.needsDisplay = true
    }

    final class DrawingView: NSView {
        var drawing: GraphDrawing?
        override var isFlipped: Bool { true }

        override func draw(_ dirtyRect: NSRect) {
            guard let drawing, let context = NSGraphicsContext.current?.cgContext else { return }
            let scale = drawing.scale
            let origin = drawing.origin
            let step = max(6, 24 * scale)
            let dotSize = 1.2 * scale
            context.setFillColor(NSColor(drawing.colors.dots).cgColor)
            for y in stride(from: origin.y.truncatingRemainder(dividingBy: step), to: bounds.height, by: step) {
                for x in stride(from: origin.x.truncatingRemainder(dividingBy: step), to: bounds.width, by: step) {
                    context.addEllipse(in: CGRect(x: x, y: y, width: dotSize, height: dotSize))
                }
            }
            context.fillPath()

            context.setStrokeColor(NSColor(drawing.colors.edge).cgColor)
            context.setLineWidth(scale)
            for route in drawing.routes {
                context.setLineDash(phase: 0, lengths: route.dashed ? [5 * scale, 4 * scale] : [])
                context.addLines(between: route.points.map {
                    CGPoint(x: origin.x + $0.x * scale, y: origin.y + $0.y * scale)
                })
                context.strokePath()
            }
        }
    }
}
