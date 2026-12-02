import SwiftUI

struct GraphView: View {
    let graph: GraphLayout
    let colors: LinkyColors
    let label: (String) -> String
    let edit: (Person) -> Void
    let delete: (Person) -> Void
    @State private var zoom: CGFloat = 1
    @State private var pan: CGSize = .zero
    @GestureState private var drag: CGSize = .zero
    @GestureState private var magnification: CGFloat = 1

    private func fit(_ size: CGSize) -> CGFloat {
        min(1, max(0.05, 0.9 * min(size.width / graph.bounds.width, size.height / graph.bounds.height)))
    }

    var body: some View {
        GeometryReader { proxy in
            let scale = min(3, max(0.05, fit(proxy.size) * zoom * magnification))
            let origin = CGPoint(x: proxy.size.width / 2 - graph.bounds.midX * scale + pan.width + drag.width,
                                 y: proxy.size.height / 2 - graph.bounds.midY * scale + pan.height + drag.height)
            ZStack(alignment: .bottomLeading) {
                Canvas { context, size in
                    let step = max(6, 24 * scale)
                    var dots = Path()
                    for y in stride(from: origin.y.truncatingRemainder(dividingBy: step), to: size.height, by: step) {
                        for x in stride(from: origin.x.truncatingRemainder(dividingBy: step), to: size.width, by: step) {
                            dots.addEllipse(in: CGRect(x: x, y: y, width: 1.2 * scale, height: 1.2 * scale))
                        }
                    }
                    context.fill(dots, with: .color(colors.dots))
                    for route in graph.routes {
                        var path = Path()
                        path.addLines(route.points.map { CGPoint(x: origin.x + $0.x * scale, y: origin.y + $0.y * scale) })
                        context.stroke(path, with: .color(colors.edge),
                            style: StrokeStyle(lineWidth: scale, dash: route.dashed ? [5 * scale, 4 * scale] : []))
                    }
                }
                .background(colors.surface)
                .accessibilityHidden(true)
                .gesture(DragGesture().updating($drag) { value, state, _ in state = value.translation }
                    .onEnded { value in
                        pan.width += value.translation.width
                        pan.height += value.translation.height
                    })
                ForEach(graph.cards.indices, id: \.self) { index in
                    let card = graph.cards[index]
                    cardView(card)
                        .frame(width: card.width, height: card.height)
                        .scaleEffect(scale)
                        .position(x: origin.x + card.center.x * scale, y: origin.y + card.center.y * scale)
                }
                VStack(spacing: 0) {
                    control("plus", "zoomIn") { zoom = min(3 / fit(proxy.size), zoom * 1.4) }
                    Divider().overlay(colors.border)
                    control("minus", "zoomOut") { zoom = max(0.05 / fit(proxy.size), zoom / 1.4) }
                    Divider().overlay(colors.border)
                    control("arrow.up.left.and.arrow.down.right", "fitView") { zoom = 1; pan = .zero }
                }
                .frame(width: 28)
                .background(colors.surface)
                .clipShape(RoundedRectangle(cornerRadius: 4))
                .overlay(RoundedRectangle(cornerRadius: 4).strokeBorder(colors.border))
                .padding(14)
            }
            .simultaneousGesture(MagnifyGesture().updating($magnification) { value, state, _ in
                state = value.magnification
            }.onEnded { value in
                zoom = min(3 / fit(proxy.size), max(0.05 / fit(proxy.size), zoom * value.magnification))
            })
        }
        .background {
            TrackpadPan { x, y in
                pan.width += x
                pan.height += y
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(colors.border).allowsHitTesting(false))
        .accessibilityLabel(label("relationshipGraph"))
    }

    private func control(_ icon: String, _ key: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: 12, weight: .medium))
                .frame(width: 28, height: 27).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(colors.ink)
        .accessibilityLabel(label(key))
        .help(label(key))
    }

    @ViewBuilder private func cardView(_ card: GraphCard) -> some View {
        if let person = card.person {
            Button { edit(person) } label: {
                VStack(alignment: .leading, spacing: 3.2) {
                    Text(person.displayName).font(geist(16, .bold))
                    Text(label(person.category.rawValue)).font(geist(14))
                    if let type = person.kinshipType {
                        Text(label(type)).font(geist(14))
                    } else if let legacy = person.kinshipLabel {
                        Text(legacy).font(geist(14))
                    } else if let year = person.meetingYear {
                        Text(label("metIn").replacingOccurrences(of: "{year}", with: String(year))).font(geist(14))
                    }
                }
                .lineLimit(1)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .padding(.horizontal, 12)
                .padding(.leading, 3)
                .background(colors.surface)
                .overlay(alignment: .leading) { Rectangle().fill(colors.accent(person.category)).frame(width: 4) }
                .clipShape(RoundedRectangle(cornerRadius: 8))
                .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(colors.border).allowsHitTesting(false))
                .contentShape(RoundedRectangle(cornerRadius: 8))
            }
            .buttonStyle(.plain)
            .foregroundStyle(colors.ink)
            .contextMenu {
                Button(label("edit")) { edit(person) }
                Button(label("delete"), role: .destructive) { delete(person) }
            }
        } else {
            Text(label("me")).font(geist(16, .bold))
                .foregroundStyle(colors.surface)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(colors.ink, in: RoundedRectangle(cornerRadius: 8))
        }
    }
}
