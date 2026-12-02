import Foundation

struct GraphCard {
    var person: Person?
    var center: CGPoint
    var width: CGFloat { person == nil ? 72 : 160 }
    var height: CGFloat { person.map { $0.hasDetail ? 84 : 64 } ?? 43 }
    var bounds: CGRect {
        CGRect(x: center.x - width / 2, y: center.y - height / 2, width: width, height: height)
    }

    func port(dx: CGFloat, dy: CGFloat) -> CGPoint {
        let scale = max(abs(dx) / (width / 2), abs(dy) / (height / 2))
        return CGPoint(x: center.x + dx / scale, y: center.y + dy / scale)
    }
}

struct GraphRoute {
    var points: [CGPoint]
    var dashed = false
}

struct GraphLayout {
    var cards = [GraphCard(person: nil, center: .zero)]
    var routes: [GraphRoute] = []

    var bounds: CGRect {
        var rect = cards[0].bounds
        for card in cards.dropFirst() { rect = rect.union(card.bounds) }
        for point in routes.flatMap(\.points) {
            rect = rect.union(CGRect(origin: point, size: .zero))
        }
        return rect
    }

    init(people: [Person], family: Bool) {
        let spacing: CGFloat = 220
        let generationSpacing: CGFloat = 160
        let rowClearance: CGFloat = 58
        let me = cards[0]
        if !family {
            let radius = max(180, CGFloat(people.count) * spacing / (2 * .pi))
            for (index, person) in people.enumerated() {
                let angle = CGFloat(index) / CGFloat(people.count) * 2 * .pi + .pi / 2
                let x = radius * cos(angle)
                let y = radius * sin(angle)
                let card = GraphCard(person: person, center: CGPoint(x: x, y: y))
                cards.append(card)
                routes.append(GraphRoute(points: [me.port(dx: x, dy: y), card.port(dx: -x, dy: -y)]))
            }
            return
        }

        let byID = Dictionary(uniqueKeysWithValues: people.map { ($0.id, $0) })
        var branches: [String: [Person]] = [:]
        var ancestors: [Person] = []
        var descendants: [Person] = []
        var sideCount = 0
        for person in people {
            if person.generation == 0 {
                sideCount += 1
                let rank = (sideCount + 1) / 2
                let side: CGFloat = sideCount.isMultiple(of: 2) ? 1 : -1
                let x = side * CGFloat(rank) * spacing
                let lane = -rowClearance - CGFloat(rank - 1) * 12
                let card = GraphCard(person: person, center: CGPoint(x: x, y: 0))
                cards.append(card)
                routes.append(GraphRoute(points: [
                    CGPoint(x: side * me.width / 2, y: 0), CGPoint(x: side * spacing / 2, y: lane),
                    CGPoint(x: x, y: lane), CGPoint(x: x, y: -card.height / 2),
                ]))
            } else if let id = person.lineageViaId, let via = byID[id], person.canLink(through: via) {
                branches[id, default: []].append(person)
            } else if person.generation < 0 {
                ancestors.append(person)
            } else {
                descendants.append(person)
            }
        }
        let sideClearance = sideCount > 0 ? rowClearance + CGFloat((sideCount + 1) / 2 - 1) * 12 : 0

        func slots(_ person: Person) -> CGFloat {
            branches[person.id]?.map(slots).reduce(0, +) ?? 1
        }

        func place(_ row: [Person], from start: CGFloat, via: GraphCard) {
            var left = start
            for (index, person) in row.enumerated() {
                let width = slots(person) * spacing
                let direction: CGFloat = person.generation < 0 ? -1 : 1
                let clearance = direction < 0 ? sideClearance : 0
                let x = left + width / 2
                let y = CGFloat(person.generation) * generationSpacing + direction * clearance
                let card = GraphCard(person: person, center: CGPoint(x: x, y: y))
                cards.append(card)
                var points = [CGPoint(x: via.center.x, y: via.center.y + direction * via.height / 2)]
                if via.person == nil {
                    points.append(CGPoint(x: -28 + 56 * CGFloat(index + 1) / CGFloat(row.count + 1),
                                          y: direction * (clearance + 16 + me.height / 2)))
                    points.append(CGPoint(x: x, y: direction * (clearance + generationSpacing - rowClearance)))
                } else {
                    points.append(CGPoint(x: x, y: y - direction * rowClearance))
                }
                points.append(CGPoint(x: x, y: y - direction * card.height / 2))
                routes.append(GraphRoute(points: direction < 0 ? Array(points.reversed()) : points,
                                         dashed: via.person == nil && abs(person.generation) > 1))
                if let branch = branches[person.id] { place(branch, from: left, via: card) }
                left += width
            }
        }

        for row in [ancestors, descendants] {
            place(row, from: -row.map(slots).reduce(0, +) * spacing / 2, via: me)
        }
    }
}
