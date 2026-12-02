import SwiftUI

private enum Panel: Identifiable {
    case settings, editor(Person, Bool), delete(Person)

    var id: String {
        switch self {
        case .settings: return "settings"
        case .editor: return "editor"
        case .delete: return "delete"
        }
    }
}

struct MainView: View {
    @State var data: DesktopData
    @Environment(\.colorScheme) private var systemScheme
    @State private var family = true
    @State private var panel: Panel?
    @State private var error: String?
    @State private var translations: [String: [String: String]] = [:]

    init(data: DesktopData) { _data = State(initialValue: data) }

    private var colors: LinkyColors {
        LinkyColors(dark: data.theme == "dark" || (data.theme != "light" && systemScheme == .dark))
    }

    private func text(_ key: String) -> String {
        translations[data.language]?[key] ?? translations["en"]?[key] ?? key
    }

    var body: some View {
        GeometryReader { proxy in
            let inset = min(48, max(16, proxy.size.width * 0.04))
            VStack(spacing: 0) {
                HStack {
                    Text("Linky").font(geist(20, .semibold)).tracking(-1.2)
                    Spacer()
                    Button(text("settings")) { panel = .settings }.buttonStyle(LinkyButton(colors: colors))
                }
                .padding(.horizontal, inset)
                .frame(height: 64)
                .background(colors.surface)
                .overlay(alignment: .bottom) { Rectangle().fill(colors.border).frame(height: 1) }

                VStack(spacing: 16) {
                    if data.needsRecovery {
                        Text(text("recoveryDescription"))
                            .font(geist(14)).foregroundStyle(colors.danger)
                    }
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 12) { addActions; Spacer(minLength: 0); layerSwitch }
                        VStack(alignment: .leading, spacing: 12) { addActions; layerSwitch }
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    GraphView(graph: GraphLayout(
                        people: data.people.filter { ($0.category == .relative) == family }, family: family),
                        colors: colors, label: text,
                        edit: { panel = .editor($0, false) }, delete: { panel = .delete($0) })
                        .id(family)
                }
                .padding(inset)
                .frame(maxWidth: 1600)
                .frame(maxWidth: .infinity)
            }
            .sheet(item: $panel, onDismiss: { error = nil }) { item in
                panelView(item, size: proxy.size)
                    .foregroundStyle(colors.ink)
                    .environment(\.colorScheme, colors.dark ? .dark : .light)
            }
        }
        .background(colors.page)
        .foregroundStyle(colors.ink)
        .task {
            for locale in ["en", "ru"] {
                if let url = Bundle.main.url(forResource: locale, withExtension: "json"),
                   let bytes = try? Data(contentsOf: url),
                   let catalog = try? JSONDecoder().decode([String: String].self, from: bytes) {
                    translations[locale] = catalog
                }
            }
        }
    }

    private var addActions: some View {
        HStack(spacing: -1) {
            ForEach(family ? [Category.relative] : [Category.friend, .acquaintance], id: \.self) { category in
                Button {
                    panel = .editor(Person(category: category), true)
                } label: {
                    HStack(spacing: 8) {
                        Circle().fill(colors.accent(category)).frame(width: 8, height: 8)
                        Text(text(category.addKey)).fixedSize()
                    }
                }
                .buttonStyle(LinkyButton(colors: colors))
            }
        }
        .disabled(data.needsRecovery)
    }

    private var layerSwitch: some View {
        HStack(spacing: 2) {
            layerButton("relatives", selected: family) { family = true }
            layerButton("friendsAndAcquaintances", selected: !family) { family = false }
        }
        .padding(3)
        .background(colors.page, in: RoundedRectangle(cornerRadius: 8))
        .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(colors.border).allowsHitTesting(false))
        .accessibilityLabel(text("relationshipLayer"))
    }

    private func layerButton(_ key: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 6) {
                Text("\u{2713}").opacity(selected ? 1 : 0).accessibilityHidden(true)
                Text(text(key)).fixedSize()
            }
            .font(geist(14, .medium))
            .foregroundStyle(selected ? colors.ink : colors.muted)
            .padding(.horizontal, 10)
            .frame(height: 30)
            .background(selected ? colors.surface : .clear, in: RoundedRectangle(cornerRadius: 5))
            .overlay(RoundedRectangle(cornerRadius: 5).strokeBorder(selected ? colors.border : .clear))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    @ViewBuilder private func panelView(_ item: Panel, size: CGSize) -> some View {
        let compactWidth = max(280, size.width - 32)
        switch item {
        case .settings:
            SettingsView(data: data, colors: colors, label: text, close: { panel = nil },
                         change: { language, theme in
                try data.save(people: data.people, language: language, theme: theme)
            }, restore: { people in
                try data.save(people: people, language: data.language, theme: data.theme, restoring: true)
            })
            .frame(width: min(672, compactWidth), height: min(610, size.height - 32))
        case let .editor(person, adding):
            EditorView(person: person, people: data.people, adding: adding, colors: colors, label: text,
                       cancel: { panel = nil }, save: { changed in
                var people = data.people
                if let index = people.firstIndex(where: { $0.id == changed.id }) {
                    people[index] = changed
                } else {
                    people.append(changed)
                }
                try saveGraph(people)
                family = changed.category == .relative
                panel = nil
            }, delete: {
                try saveGraph(data.people.filter { $0.id != person.id })
                panel = nil
            })
            .frame(width: min(448, compactWidth))
        case let .delete(person):
            ModalPanel(title: text("deleteRelationship"), colors: colors) {
                VStack(alignment: .leading, spacing: 10) {
                    Text(text("deleteDescription").replacingOccurrences(of: "{name}", with: person.displayName))
                    if let error { Text(error).foregroundStyle(colors.danger) }
                }
                .font(geist(14)).foregroundStyle(colors.muted).padding(20)
            } footer: {
                Button(text("cancel")) { panel = nil; error = nil }
                    .buttonStyle(LinkyButton(colors: colors)).keyboardShortcut(.cancelAction)
                Button(text("delete")) {
                    do {
                        try saveGraph(data.people.filter { $0.id != person.id })
                        error = nil
                        panel = nil
                    } catch { self.error = text("backupErrorWrite") }
                }
                .buttonStyle(LinkyButton(colors: colors, danger: true))
            }
            .frame(width: min(448, compactWidth))
        }
    }

    private func saveGraph(_ people: [Person]) throws {
        let byID = Dictionary(uniqueKeysWithValues: people.map { ($0.id, $0) })
        let normalized = people.map { person in
            var value = person
            if let id = person.lineageViaId, byID[id].map(person.canLink(through:)) != true {
                value.lineageViaId = nil
            }
            return value
        }
        try data.save(people: normalized, language: data.language, theme: data.theme)
    }
}
