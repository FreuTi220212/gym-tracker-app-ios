import SwiftUI

struct TrainingView: View {
    @Environment(Store.self) private var store
    @State private var showWorkout = false
    @State private var editing: Template?
    @State private var deleting: Template?

    var body: some View {
        let data = store.data
        let list = data.templates(at: data.selectedGymID)
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Theme.s3) {
                    gymPicker
                    if let active = data.active { activeTile(active) }
                    ForEach(data.splits(in: list), id: \.self) { split in
                        SectionLabel(text: split.isEmpty ? "Other" : split).padding(.top, Theme.s1)
                        ForEach(list.filter { $0.split == split }) { templateTile($0) }
                    }
                    if list.isEmpty {
                        Text("No templates for this gym yet").foregroundStyle(Theme.textSub).padding(.top, Theme.s3)
                    }
                    if data.active == nil {
                        Button("Start empty workout") { start(nil) }.buttonStyle(PillButton())
                    }
                }
                .padding(Theme.s3)
            }
            .screen()
            .navigationTitle("Workout")
            .toolbar {
                Button("New template", systemImage: "plus") {
                    editing = Template(name: "", split: list.last?.split ?? "", gymID: data.selectedGymID)
                }
            }
        }
        .fullScreenCover(isPresented: $showWorkout) { WorkoutView() }
        .sheet(item: $editing) { TemplateEditor(draft: $0) }
        .confirmationDialog("Delete \(deleting?.name ?? "")?", isPresented: Binding(
            get: { deleting != nil }, set: { if !$0 { deleting = nil } }), titleVisibility: .visible,
            presenting: deleting) { template in
            Button("Delete template", role: .destructive) {
                store.update { $0.templates.removeAll { $0.id == template.id } }
            }
        }
    }

    private var gymPicker: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Theme.s2) {
                ForEach(store.data.gyms) { gym in
                    let selected = gym.id == store.data.selectedGymID
                    Button(gym.name) { store.update { $0.selectedGymID = gym.id } }
                        .buttonStyle(PillButton(filled: selected))
                        .accessibilityAddTraits(selected ? .isSelected : [])
                }
            }
        }
    }

    private func activeTile(_ workout: Workout) -> some View {
        Button { showWorkout = true } label: {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    Text(workout.name).font(.headline)
                    Text("\(workout.gymName) · \(workout.doneSets) sets done")
                        .font(.subheadline).foregroundStyle(Theme.textSub)
                }
                Spacer()
                Text("Continue").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.accent)
            }
            .tile()
        }
        .buttonStyle(.plain)
    }

    private func templateTile(_ template: Template) -> some View {
        HStack(spacing: Theme.s3) {
            VStack(alignment: .leading, spacing: 3) {
                Text(template.name).font(.headline)
                Text(template.items.compactMap { store.data.exercise($0.exerciseID)?.name }.joined(separator: ", "))
                    .font(.footnote).foregroundStyle(Theme.textSub).lineLimit(2)
            }
            Spacer(minLength: 0)
            Menu {
                Button("Edit", systemImage: "pencil") { editing = template }
                Button("Duplicate", systemImage: "plus.square.on.square") {
                    store.update { $0.duplicateTemplate(template.id) }
                }
                Button("Delete", systemImage: "trash", role: .destructive) { deleting = template }
            } label: {
                Image(systemName: "ellipsis").frame(width: 32, height: 44).contentShape(Rectangle())
            }
            .foregroundStyle(Theme.textSub)
            .accessibilityLabel("Options for \(template.name)")
            Button("Start") { start(template) }
                .buttonStyle(PillButton(filled: true))
                .disabled(store.data.active != nil)
                .opacity(store.data.active == nil ? 1 : 0.4)
                .accessibilityIdentifier("start-\(template.name)")
        }
        .tile()
    }

    private func start(_ template: Template?) {
        store.update { $0.startWorkout(template) }
        showWorkout = true
    }
}
