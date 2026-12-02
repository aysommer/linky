import AppKit
import SwiftUI
import UniformTypeIdentifiers

struct ModalPanel<Content: View, Footer: View>: View {
    let title: String
    let colors: LinkyColors
    @ViewBuilder var content: Content
    @ViewBuilder var footer: Footer

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(geist(18, .semibold))
                .accessibilityAddTraits(.isHeader)
                .padding(20)
            content
            HStack(spacing: 8) {
                Spacer()
                footer
            }
            .padding(20)
            .background(colors.page)
            .overlay(alignment: .top) { Rectangle().fill(colors.border).frame(height: 1) }
        }
        .background(colors.surface)
    }
}

struct EditorView: View {
    @State var person: Person
    let people: [Person]
    let adding: Bool
    let colors: LinkyColors
    let label: (String) -> String
    let cancel: () -> Void
    let save: (Person) throws -> Void
    let delete: () -> Void
    @State private var year = ""
    @State private var issue: String?
    @FocusState private var nameFocused: Bool

    private var availableTypes: [String] {
        Person.kinships.filter { type in
            !["Father", "Mother"].contains(type) || !people.contains { other in
                other.id != person.id && other.category == .relative
                    && (other.kinshipType ?? other.kinshipLabel?.trimmed)?.lowercased() == type.lowercased()
            }
        }
    }

    private var possibleBranches: [Person] { people.filter { $0.id != person.id && person.canLink(through: $0) } }

    var body: some View {
        ModalPanel(title: label(adding ? person.category.addKey : "editRelationship"), colors: colors) {
            VStack(alignment: .leading, spacing: 14) {
                field("displayName") {
                    TextField(label("displayName"), text: $person.displayName)
                        .textFieldStyle(.plain).padding(9)
                        .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(colors.border))
                        .focused($nameFocused)
                }
                if !adding {
                    field("category") {
                        Picker(label("category"), selection: $person.category) {
                            ForEach(Category.allCases, id: \.self) { Text(label($0.rawValue)).tag($0) }
                        }.labelsHidden()
                    }
                }
                if person.category == .relative {
                    field("relationshipType") {
                        Picker(label("relationshipType"), selection: $person.kinshipType) {
                            Text(person.kinshipLabel ?? label("chooseRelationshipType")).tag(nil as String?)
                            ForEach(availableTypes, id: \.self) { Text(label($0)).tag(Optional($0)) }
                        }.labelsHidden()
                    }
                    if !possibleBranches.isEmpty {
                        field("familyBranch") {
                            Picker(label("familyBranch"), selection: $person.lineageViaId) {
                                Text(label("unassigned")).tag(nil as String?)
                                ForEach(possibleBranches) { Text($0.displayName).tag(Optional($0.id)) }
                            }.labelsHidden()
                        }
                    }
                } else {
                    field("meetingYear") {
                        TextField(label("meetingYear"), text: $year)
                            .textFieldStyle(.plain).padding(9)
                            .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(colors.border))
                    }
                }
                if let issue { Text(label(issue)).foregroundStyle(colors.danger) }
            }
            .padding(.horizontal, 20).padding(.bottom, 20)
        } footer: {
            if !adding {
                Button(label("delete"), action: delete).buttonStyle(LinkyButton(colors: colors, danger: true))
                Spacer()
            }
            Button(label("cancel"), action: cancel)
                .buttonStyle(LinkyButton(colors: colors)).keyboardShortcut(.cancelAction)
            Button(label("save"), action: submit)
                .buttonStyle(LinkyButton(colors: colors, primary: true)).keyboardShortcut(.defaultAction)
                .disabled(person.displayName.trimmed.isEmpty || (person.category == .relative
                    && person.kinshipType == nil && person.kinshipLabel == nil))
        }
        .font(geist(14))
        .frame(width: 448)
        .onAppear {
            year = person.meetingYear.map { String($0) } ?? ""
            nameFocused = true
        }
        .onChange(of: person.category) { _, _ in
            person.kinshipType = nil
            person.kinshipLabel = nil
            person.lineageViaId = nil
        }
        .onChange(of: person.kinshipType) { _, _ in
            if !possibleBranches.contains(where: { $0.id == person.lineageViaId }) { person.lineageViaId = nil }
        }
    }

    private func field<Content: View>(_ key: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label(key)).font(geist(14, .medium))
            content()
        }
    }

    private func submit() {
        var result = person
        result.displayName = person.displayName.trimmed
        if result.category == .relative {
            result.meetingYear = nil
            if result.kinshipType != nil { result.kinshipLabel = nil }
        } else {
            let value = year.trimmed
            result.meetingYear = Int(value)
            if !value.isEmpty {
                guard value.utf8.count == 4, let yearNumber = result.meetingYear,
                      (1000...Calendar.current.component(.year, from: Date())).contains(yearNumber) else {
                    issue = "invalidYear"
                    return
                }
            }
        }
        do { try save(result) }
        catch let failure as DataIssue { issue = failure.key }
        catch { issue = "backupErrorWrite" }
    }
}

struct SettingsView: View {
    let data: DesktopData
    let colors: LinkyColors
    let label: (String) -> String
    let close: () -> Void
    let change: (String, String) throws -> Void
    let restore: ([Person]) throws -> Void
    @State private var choosingBackup = false
    @State private var pending: Backup?
    @State private var status: String?
    @State private var issue: String?

    var body: some View {
        ModalPanel(title: label("settings"), colors: colors) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    LinkyCard(colors: colors) {
                        VStack(alignment: .leading, spacing: 0) {
                            heading("appearance")
                            row("theme", description: label("themeDescription")) {
                                Picker(label("theme"), selection: Binding(
                                    get: { data.theme }, set: { update(data.language, $0) }
                                )) {
                                    Text(label("themeSystem")).tag("system")
                                    Text(label("themeLight")).tag("light")
                                    Text(label("themeDark")).tag("dark")
                                }.labelsHidden()
                            }
                            row("language") {
                                Picker(label("language"), selection: Binding(
                                    get: { data.language }, set: { update($0, data.theme) }
                                )) {
                                    Text(label("english")).tag("en")
                                    Text(label("russian")).tag("ru")
                                }.labelsHidden()
                            }
                        }
                    }
                    LinkyCard(colors: colors) {
                        VStack(alignment: .leading, spacing: 0) {
                            heading("pwaUpdates")
                            row("installedVersion", title: version, description: label("desktopUpdatesUnavailable")) {
                                EmptyView()
                            }
                        }
                    }
                    LinkyCard(colors: colors) {
                        VStack(alignment: .leading, spacing: 0) {
                            heading("backupRestore")
                            row("exportBackup", description: label("exportDescription")) {
                                Button(label("exportJson"), action: export)
                                    .buttonStyle(LinkyButton(colors: colors))
                                    .disabled(data.needsRecovery)
                            }
                            row("restoreBackup", description: label("restoreDescription")) {
                                Button(label("importJson")) { choosingBackup = true }
                                    .buttonStyle(LinkyButton(colors: colors))
                            }
                            if let pending {
                                VStack(alignment: .leading, spacing: 10) {
                                    Text(label("backupCount").replacingOccurrences(of: "{count}", with: String(pending.people.count)))
                                    Text(label("replaceWarning")).foregroundStyle(colors.muted)
                                    HStack {
                                        Spacer()
                                        Button(label("cancel")) { self.pending = nil }
                                            .buttonStyle(LinkyButton(colors: colors))
                                        Button(label("replaceGraph")) {
                                            do {
                                                try restore(pending.people)
                                                status = label("imported").replacingOccurrences(of: "{count}", with: String(pending.people.count))
                                                self.pending = nil
                                                issue = nil
                                            } catch { issue = "backupErrorWrite" }
                                        }.buttonStyle(LinkyButton(colors: colors, danger: true))
                                    }
                                }.padding(16).background(colors.page)
                            }
                        }
                    }
                    if let issue { Text(label(issue)).foregroundStyle(colors.danger) }
                    if let status { Text(status).foregroundStyle(colors.muted) }
                }.padding(20)
            }
        } footer: {
            Button(label("done"), action: close)
                .buttonStyle(LinkyButton(colors: colors, primary: true)).keyboardShortcut(.cancelAction)
        }
        .font(geist(14))
        .frame(width: 672, height: 610)
        .fileImporter(isPresented: $choosingBackup, allowedContentTypes: [.json]) { result in
            do {
                let url = try result.get()
                let scoped = url.startAccessingSecurityScopedResource()
                defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                pending = try Backup.read(Data(contentsOf: url))
                status = nil
                issue = nil
            } catch let failure as DataIssue {
                pending = nil
                issue = failure.key
            } catch {
                pending = nil
                issue = "backupErrorUnknown"
            }
        }
    }

    private var version: String {
        label("installedVersion").replacingOccurrences(of: "{version}",
            with: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")
    }

    private func heading(_ key: String) -> some View {
        Text(label(key)).font(geist(14, .semibold))
            .accessibilityAddTraits(.isHeader)
            .padding(.horizontal, 16).padding(.vertical, 14)
    }

    private func row<Content: View>(_ key: String, title: String? = nil, description: String? = nil,
                                    @ViewBuilder content: () -> Content) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(title ?? label(key)).font(geist(14, .medium))
                if let description { Text(description).foregroundStyle(colors.muted) }
            }
            Spacer()
            content()
        }
        .padding(.horizontal, 16).padding(.vertical, 14)
        .overlay(alignment: .top) { Rectangle().fill(colors.border).frame(height: 1) }
    }

    private func update(_ language: String, _ theme: String) {
        do { try change(language, theme); issue = nil }
        catch let failure as DataIssue { issue = failure.key }
        catch { issue = "backupErrorWrite" }
    }

    private func export() {
        do {
            let bytes = try data.backup()
            guard let window = NSApp.keyWindow else { return }
            let panel = NSSavePanel()
            panel.allowedContentTypes = [.json]
            panel.nameFieldStringValue = "linky-backup.json"
            panel.beginSheetModal(for: window) { response in
                guard response == .OK, let url = panel.url else { return }
                do {
                    try bytes.write(to: url, options: .atomic)
                    status = label("exportedBackup")
                    issue = nil
                } catch { issue = "backupErrorWrite" }
            }
        } catch { issue = "backupErrorWrite" }
    }
}
