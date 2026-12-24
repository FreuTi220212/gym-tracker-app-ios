import SwiftUI
import UniformTypeIdentifiers

struct BackupFile: FileDocument {
    static let readableContentTypes: [UTType] = [.json]
    var raw: Data
    init(raw: Data) { self.raw = raw }
    init(configuration: ReadConfiguration) throws { raw = configuration.file.regularFileContents ?? Data() }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: raw) }
}

struct MoreView: View {
    @Environment(Store.self) private var store
    @State private var renaming: Gym?
    @State private var adding = false
    @State private var name = ""
    @State private var deleting: Gym?
    @State private var backup: BackupFile?
    @State private var importing = false
    @State private var incoming: Data?

    var body: some View {
        NavigationStack {
            List {
                Section("Gyms") {
                    ForEach(store.data.gyms) { gym in
                        HStack {
                            Text(gym.name)
                            Spacer()
                            Menu {
                                Button("Rename", systemImage: "pencil") { name = gym.name; renaming = gym }
                                if store.data.gyms.count > 1, store.data.active?.gymID != gym.id {
                                    Button("Delete", systemImage: "trash", role: .destructive) { deleting = gym }
                                }
                            } label: { Image(systemName: "ellipsis").frame(width: 44, height: 28) }
                                .foregroundStyle(Theme.textSub)
                                .accessibilityLabel("Options for \(gym.name)")
                        }
                    }
                    Button("Add gym") { name = ""; adding = true }
                }
                .glassRow()
                Section {
                    Button("Export backup") { backup = (try? Store.encode(store.data)).map(BackupFile.init(raw:)) }
                    Button("Import backup") { importing = true }
                } header: { Text("Data") } footer: { Text("Everything stays on this iPhone") }
                .glassRow()
                Section {
                    LabeledContent("Version", value: Bundle.main.object(
                        forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")
                } footer: { Text("Exercise library: free-exercise-db, public domain") }
                .glassRow()
            }
            .screen()
            .navigationTitle("More")
        }
        .alert("Rename gym", isPresented: shown($renaming), presenting: renaming) { gym in
            TextField("Name", text: $name)
            Button("Save") {
                guard let clean else { return }
                store.update { data in
                    if let i = data.gyms.firstIndex(where: { $0.id == gym.id }) { data.gyms[i].name = clean }
                }
            }
            Button("Cancel", role: .cancel) {}
        }
        .alert("New gym", isPresented: $adding) {
            TextField("Name", text: $name)
            Button("Add") {
                if let clean { store.update { $0.gyms.append(Gym(name: clean)) } }
            }
            Button("Cancel", role: .cancel) {}
        }
        .confirmationDialog("Delete \(deleting?.name ?? "")?", isPresented: shown($deleting),
                            titleVisibility: .visible, presenting: deleting) { gym in
            Button("Delete gym", role: .destructive) { store.update { $0.deleteGym(gym.id) } }
        } message: { _ in Text("Its templates move to all gyms. History stays") }
        .fileExporter(isPresented: shown($backup), document: backup, contentType: .json,
                      defaultFilename: "gym-backup-\(Date.now.formatted(.iso8601.year().month().day()))") { result in
            if case .failure(let error) = result { store.message = "Export failed: \(error.localizedDescription)" }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { read($0) }
        .alert("Replace all data?", isPresented: shown($incoming), presenting: incoming) { raw in
            Button("Replace", role: .destructive) {
                do { try store.restore(from: raw) } catch { store.message = "This file is not a gym backup" }
            }
            Button("Cancel", role: .cancel) {}
        } message: { _ in Text("The current data is kept as a file in the Files app") }
    }

    private var clean: String? {
        let text = name.trimmingCharacters(in: .whitespaces)
        return text.isEmpty ? nil : text
    }

    private func shown<T>(_ value: Binding<T?>) -> Binding<Bool> {
        Binding(get: { value.wrappedValue != nil }, set: { if !$0 { value.wrappedValue = nil } })
    }

    private func read(_ result: Result<URL, Error>) {
        do {
            let url = try result.get()
            let access = url.startAccessingSecurityScopedResource()
            defer { if access { url.stopAccessingSecurityScopedResource() } }
            incoming = try Data(contentsOf: url)
        } catch {
            store.message = "Import failed: \(error.localizedDescription)"
        }
    }
}
