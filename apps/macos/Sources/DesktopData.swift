import Foundation

enum Category: String, Codable, CaseIterable {
    case relative, friend, acquaintance

    var addKey: String {
        switch self {
        case .relative: return "addRelative"
        case .friend: return "addFriend"
        case .acquaintance: return "addAcquaintance"
        }
    }
}

struct Person: Codable, Identifiable, Equatable {
    var id = UUID().uuidString
    var displayName = ""
    var category: Category
    var kinshipType: String?
    var kinshipLabel: String?
    var lineageViaId: String?
    var meetingYear: Int?

    static let kinships = [
        "Father", "Mother", "Grandfather", "Grandmother", "Great-grandfather", "Great-grandmother",
        "Brother", "Sister", "Son", "Daughter", "Grandson", "Granddaughter", "Great-grandson",
        "Great-granddaughter", "Uncle", "Aunt", "Cousin", "Nephew", "Niece", "Spouse", "Partner",
        "Stepfather", "Stepmother", "Stepbrother", "Stepsister", "Other",
    ]
    private static let generations = [
        "great-grandfather": -3, "great-grandmother": -3, "grandfather": -2, "grandmother": -2,
        "father": -1, "mother": -1, "son": 1, "daughter": 1, "grandson": 2, "granddaughter": 2,
        "great-grandson": 3, "great-granddaughter": 3,
    ]

    var generation: Int {
        guard category == .relative else { return 0 }
        return Self.generations[(kinshipType ?? kinshipLabel ?? "").trimmed.lowercased()] ?? 0
    }

    var hasDetail: Bool { kinshipType != nil || kinshipLabel != nil || meetingYear != nil }

    func canLink(through via: Person) -> Bool {
        abs(generation) > 1 && via.generation == generation - (generation < 0 ? -1 : 1)
    }
}

extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}

struct Backup: Codable {
    var version: Int = 3
    var people: [Person]

    static func read(_ data: Data) throws -> Backup {
        let backup = try JSONDecoder().decode(Self.self, from: data)
        guard (1...3).contains(backup.version) else { throw DataIssue("backupErrorVersion") }
        try validate(backup.people)
        return backup
    }

    static func validate(_ people: [Person]) throws {
        var index: [String: Person] = [:]
        var parents = Set<String>()
        for person in people {
            guard !person.id.trimmed.isEmpty, !person.displayName.trimmed.isEmpty,
                  index.updateValue(person, forKey: person.id) == nil else {
                throw DataIssue("backupErrorUnknown")
            }
            if person.category == .relative {
                guard person.meetingYear == nil,
                      person.kinshipType.map(Person.kinships.contains) ?? true,
                      person.kinshipLabel.map({ !$0.trimmed.isEmpty }) ?? true else {
                    throw DataIssue("backupErrorUnknown")
                }
                if let type = person.kinshipType, ["Father", "Mother"].contains(type),
                   !parents.insert(type).inserted {
                    throw DataIssue(type == "Father" ? "backupErrorFather" : "backupErrorMother")
                }
            } else {
                guard person.kinshipType == nil, person.kinshipLabel == nil, person.lineageViaId == nil else {
                    throw DataIssue("backupErrorUnknown")
                }
                if let year = person.meetingYear,
                   !(1000...Calendar.current.component(.year, from: Date())).contains(year) {
                    throw DataIssue("invalidYear")
                }
            }
        }
        for person in people {
            if let id = person.lineageViaId, index[id].map(person.canLink(through:)) != true {
                throw DataIssue("backupErrorUnknown")
            }
        }
    }
}

struct DataIssue: Error {
    let key: String
    init(_ key: String) { self.key = key }
}

struct DesktopData {
    private struct Snapshot: Codable {
        struct State: Codable { var people: [Person] }
        var state: State
        var version = 0
    }

    let file: URL
    private var values: [String: String] = [:]
    private(set) var people: [Person] = []
    private(set) var needsRecovery = false

    var language: String {
        values["linky-language"] ?? (Locale.preferredLanguages.first?.hasPrefix("ru") == true ? "ru" : "en")
    }
    var theme: String { values["linky-theme"] ?? "system" }

    init(directory: URL) throws {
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
                let snapshot = try JSONDecoder().decode(Snapshot.self, from: Data(graph.utf8))
                try Backup.validate(snapshot.state.people)
                people = snapshot.state.people
            }
        } catch {
            needsRecovery = true
        }
    }

    mutating func save(people: [Person], language: String, theme: String, restoring: Bool = false) throws {
        guard !needsRecovery || restoring else { throw DataIssue("recoveryDescription") }
        try Backup.validate(people)
        let encoder = JSONEncoder()
        let snapshot = Snapshot(state: .init(people: people))
        var next = values
        next["linky-relationships"] = String(decoding: try encoder.encode(snapshot), as: UTF8.self)
        next["linky-language"] = language
        next["linky-theme"] = theme
        let directory = file.deletingLastPathComponent()
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        if needsRecovery {
            try FileManager.default.copyItem(at: file,
                to: directory.appendingPathComponent("state-unreadable-" + UUID().uuidString + ".json"))
        }
        try encoder.encode(next).write(to: file, options: .atomic)
        values = next
        self.people = people
        needsRecovery = false
    }

    func backup() throws -> Data {
        guard !needsRecovery else { throw DataIssue("recoveryDescription") }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return try encoder.encode(Backup(people: people))
    }
}
