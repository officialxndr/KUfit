import SwiftUI
import WatchKit

// MARK: - Helpers

private func durationText(_ seconds: TimeInterval) -> String {
    let s = max(0, Int(seconds))
    let h = s / 3600, m = (s % 3600) / 60, sec = s % 60
    if h > 0 { return String(format: "%d:%02d:%02d", h, m, sec) }
    return String(format: "%d:%02d", m, sec)
}

private func big(_ size: CGFloat) -> Font { .system(size: size, weight: .light, design: .rounded) }
private func strong(_ size: CGFloat) -> Font { .system(size: size, weight: .semibold, design: .rounded) }
private func plain(_ size: CGFloat) -> Font { .system(size: size, weight: .regular, design: .rounded) }

/// The app's main button: a solid light pill with dark text.
private struct InkButton: ButtonStyle {
    let palette: Palette
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(strong(17)).foregroundStyle(.black)
            .lineLimit(1).minimumScaleFactor(0.7)
            .frame(maxWidth: .infinity, minHeight: 34)
            .background(palette.text, in: Capsule())
            .opacity(configuration.isPressed ? 0.7 : 1)
    }
}

/// One tick per set, filled as sets are logged. Long workouts fall back to one smooth bar.
private struct SetTicks: View {
    let done: Int
    let total: Int
    let palette: Palette
    var body: some View {
        if total > 0 && total <= 24 {
            HStack(spacing: 2) {
                ForEach(0..<total, id: \.self) { i in
                    Capsule().fill(i < done ? palette.accent : palette.surfaceHigh)
                }
            }
            .frame(height: 4)
        } else {
            ProgressView(value: Double(min(done, max(total, 1))), total: Double(max(total, 1))).tint(palette.accent)
        }
    }
}

struct WorkoutSummary {
    let durationText: String
    let sets: Int
    let volumeText: String
    let kcal: Int
}

// MARK: - Start menu (idle)

struct StartMenuView: View {
    let snapshot: Snapshot
    @ObservedObject var wc: WatchConnectivityManager
    let palette: Palette

    private var next: TemplateItem? { snapshot.templates?.first { $0.id == snapshot.nextTemplateId } }
    /// Everything except the one already offered at the top.
    private var others: [TemplateItem] { (snapshot.templates ?? []).filter { $0.id != next?.id } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                if let next {
                    VStack(alignment: .leading, spacing: 0) {
                        Text(next.name).font(big(32)).foregroundStyle(palette.text)
                            .lineLimit(2).minimumScaleFactor(0.6)
                        Text("Up next, \(exercises(next.exerciseCount))")
                            .font(plain(13)).foregroundStyle(palette.muted)
                    }
                    Button("Start") { wc.startTemplate(next.id) }
                        .buttonStyle(InkButton(palette: palette))
                }

                VStack(spacing: 0) {
                    ForEach(others) { t in
                        Button { wc.startTemplate(t.id) } label: {
                            row(t.name, exercises(t.exerciseCount), "play.fill")
                        }
                        .buttonStyle(.plain)
                        Rectangle().fill(palette.border).frame(height: 1)
                    }
                    Button { wc.startEmpty() } label: {
                        row("Empty workout", "Add exercises on your phone", "plus")
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 6)
        }
        .navigationTitle("Train")
    }

    private func exercises(_ n: Int) -> String { n == 1 ? "1 exercise" : "\(n) exercises" }

    private func row(_ title: String, _ sub: String, _ icon: String) -> some View {
        HStack(spacing: 8) {
            VStack(alignment: .leading, spacing: 0) {
                Text(title).font(strong(16)).foregroundStyle(palette.text)
                Text(sub).font(plain(12)).foregroundStyle(palette.muted)
            }
            .lineLimit(1).minimumScaleFactor(0.7)
            Spacer(minLength: 4)
            Image(systemName: icon).font(.system(size: 13)).foregroundStyle(palette.accent)
        }
        .frame(minHeight: 46)
        .contentShape(Rectangle())
    }
}

// MARK: - Active workout

/// Icon and number close together (the default label spacing is wide on a watch).
private struct TightLabel: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 2) {
            configuration.icon
            configuration.title
        }
    }
}

private enum EntryField { case weight, reps }

struct ActiveWorkoutView: View {
    let snapshot: Snapshot
    @ObservedObject var wc: WatchConnectivityManager
    @ObservedObject var workout: WorkoutManager
    let onFinish: (WorkoutSummary) -> Void

    @State private var field: EntryField = .weight
    @State private var value: Double = 0
    /// The restEndsAtMs the user has already dismissed (so a new rest shows the ring again).
    @State private var dismissedRest: Double = 0
    @State private var confirmingDiscard = false

    private let metricsTimer = Timer.publish(every: 10, on: .main, in: .common).autoconnect()

    private var palette: Palette { Palette(snapshot.theme) }

    private var showRest: Bool {
        guard let ms = snapshot.restEndsAtMs, ms > 0, ms != dismissedRest else { return false }
        return true
    }

    var body: some View {
        NavigationStack {
            // Rest and entry are both screen *content* (not an overlay) so the Finish/Cancel
            // toolbar stays on top in both states.
            Group {
                if showRest, let end = snapshot.restEndsAt {
                    RestRingView(end: end, total: snapshot.restTotal ?? 0, palette: palette) {
                        dismissedRest = snapshot.restEndsAtMs ?? 0
                        wc.skipRest()
                    }
                } else {
                    mainContent
                }
            }
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(role: .destructive) { confirmingDiscard = true } label: {
                        Image(systemName: "xmark")
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button { finishNow() } label: {
                        Image(systemName: "checkmark").foregroundStyle(palette.accent)
                    }
                }
            }
            .confirmationDialog("Discard workout?", isPresented: $confirmingDiscard, titleVisibility: .visible) {
                Button("Discard", role: .destructive) { wc.discard() }
                Button("Cancel", role: .cancel) {}
            }
        }
        .onChange(of: snapshot.currentSet?.setId) { _, _ in syncFromSnapshot() }
        .onChange(of: snapshot.currentField) { _, _ in syncFromSnapshot() }
        .onAppear { syncFromSnapshot() }
        .onReceive(metricsTimer) { _ in
            if workout.running { wc.liveMetrics(kcal: workout.activeCalories, bpm: workout.heartRate) }
        }
    }

    // Fits one screen: compact stats, the value with +/- steppers (Digital Crown also adjusts
    // it), and a single Next/Done button. Finish/Discard live in the toolbar.
    private var mainContent: some View {
        VStack(spacing: 4) {
            if let cs = snapshot.currentSet {
                compactHeader(cs)
                Spacer(minLength: 0)
                fieldEntry(cs)
                Spacer(minLength: 0)
                nextButton(cs)
            } else {
                Spacer()
                VStack(alignment: .leading, spacing: 2) {
                    Text("All sets done").font(big(30)).foregroundStyle(palette.text)
                        .lineLimit(1).minimumScaleFactor(0.6)
                    Text("Finish, or add more on your phone.").font(plain(13)).foregroundStyle(palette.muted)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Spacer()
                Button("Finish") { finishNow() }.buttonStyle(InkButton(palette: palette))
            }
        }
        .padding(.horizontal, 6)
        .padding(.bottom, 2)
        .focusable(snapshot.currentSet != nil)
        .digitalCrownRotation(
            // Snap every crown change to a clean step (no in-between values).
            Binding(get: { value }, set: { value = snapped($0) }),
            from: 0, through: 999,
            by: stepAmount,
            // .high so a partial turn moves several steps (.low needed a near-full revolution
            // per step). Detents still snap to clean 5 / 1 values via the binding above.
            sensitivity: .high, isContinuous: false, isHapticFeedbackEnabled: true
        )
    }

    private func compactHeader(_ cs: CurrentSet) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(snapshot.exerciseName ?? "Exercise")
                .font(strong(15)).foregroundStyle(palette.text)
                .lineLimit(1).minimumScaleFactor(0.6)
            SetTicks(done: snapshot.setsDone ?? 0, total: snapshot.totalSets ?? 0, palette: palette)
            HStack(spacing: 6) {
                Text("Set \(cs.setNumber)\(cs.side.isEmpty ? "" : " \(cs.side)")")
                if let start = snapshot.startedAt {
                    Text(start, style: .timer).monospacedDigit()
                }
                Spacer(minLength: 0)
                if workout.heartRate > 0 {
                    Label("\(Int(workout.heartRate.rounded()))", systemImage: "heart.fill")
                }
                if workout.activeCalories > 0 {
                    Label("\(Int(workout.activeCalories.rounded()))", systemImage: "flame.fill")
                }
            }
            .labelStyle(TightLabel())
            .font(plain(11)).foregroundStyle(palette.muted).lineLimit(1).minimumScaleFactor(0.6)
        }
    }

    private func fieldEntry(_ cs: CurrentSet) -> some View {
        VStack(spacing: 0) {
            HStack(spacing: 6) {
                stepButton("minus") { step(-1) }.accessibilityLabel("Less")
                Text(formatValue(value))
                    .font(big(44))
                    .monospacedDigit().foregroundStyle(palette.text)
                    .frame(maxWidth: .infinity)
                    .lineLimit(1).minimumScaleFactor(0.5)
                stepButton("plus") { step(1) }.accessibilityLabel("More")
            }
            Text(fieldCaption(cs)).font(plain(12)).foregroundStyle(palette.muted)
                .lineLimit(1).minimumScaleFactor(0.7)
        }
    }

    /// "lbs, last 135 × 8" under the number, or that the set is already saved.
    private func fieldCaption(_ cs: CurrentSet) -> String {
        let unit = field == .weight ? (snapshot.unitLabel ?? "kg") : "reps"
        if cs.done == true { return "\(unit), logged" }
        return cs.prevText.isEmpty ? unit : "\(unit), last \(cs.prevText)"
    }

    private func stepButton(_ icon: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: 17, weight: .medium)).foregroundStyle(palette.text)
                .frame(width: 38, height: 38)
                .background(palette.surfaceHigh, in: Circle())
        }
        .buttonStyle(.plain)
    }

    private func nextButton(_ cs: CurrentSet) -> some View {
        // On the reps field of an already-logged set the action re-saves rather than first-logs.
        let label = field == .weight ? "Next" : (cs.done == true ? "Update" : "Log set")
        return Button(label) { next(cs) }.buttonStyle(InkButton(palette: palette))
    }

    private func finishNow() {
        onFinish(WorkoutSummary(
            durationText: durationText(snapshot.startedAt.map { Date().timeIntervalSince($0) } ?? 0),
            sets: snapshot.setsDone ?? 0,
            volumeText: snapshot.volumeText ?? "",
            kcal: Int(workout.activeCalories.rounded())
        ))
    }

    // MARK: Entry logic

    /// The increment for the current field: weight by 5, reps by 1 (in the displayed unit).
    private var stepAmount: Double { field == .weight ? 5 : 1 }

    /// Snap a value to a clean multiple of the step (no in-between values).
    private func snapped(_ v: Double) -> Double {
        max(0, (v / stepAmount).rounded() * stepAmount)
    }

    /// Adopt the field the phone is focused on (or weight by default) + load that field's value.
    private func syncFromSnapshot() {
        field = (snapshot.currentField == "reps") ? .reps : .weight
        guard let cs = snapshot.currentSet else { value = 0; return }
        value = snapped(Double(field == .weight ? cs.weight : cs.reps))
    }

    private func step(_ dir: Int) {
        value = snapped(value + Double(dir) * stepAmount)
        WKInterfaceDevice.current().play(.click)
    }

    private func next(_ cs: CurrentSet) {
        if field == .weight {
            wc.setValue(cs.exId, cs.setId, field: "weight", value: value)
            field = .reps
            value = snapped(Double(cs.reps))
            WKInterfaceDevice.current().play(.click)
        } else {
            wc.setValue(cs.exId, cs.setId, field: "reps", value: value)
            wc.completeSet(cs.exId, cs.setId)
            WKInterfaceDevice.current().play(.success)
            // The phone advances + (maybe) starts rest, then pushes a new snapshot — onChange
            // of setId resets the entry for the next set.
        }
    }

    /// Whole numbers show without a decimal; half-pound steps show one place (e.g. "137.5").
    private func formatValue(_ v: Double) -> String {
        v == v.rounded() ? String(Int(v)) : String(format: "%.1f", v)
    }
}

// MARK: - Rest ring (fullscreen countdown)

struct RestRingView: View {
    let end: Date
    let total: Double
    let palette: Palette
    let onDismiss: () -> Void

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let remaining = max(0, end.timeIntervalSince(context.date))
            let progress = total > 0 ? remaining / total : 0
            VStack(spacing: 8) {
                ZStack {
                    Circle().stroke(palette.surfaceHigh, lineWidth: 8)
                    Circle()
                        .trim(from: 0, to: progress)
                        .stroke(palette.accent, style: StrokeStyle(lineWidth: 8, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                        .animation(.linear(duration: 1), value: progress)
                    VStack(spacing: 0) {
                        Text(timerInterval: context.date...max(end, context.date), countsDown: true)
                            .font(big(38))
                            .monospacedDigit().foregroundStyle(palette.text)
                            .lineLimit(1).minimumScaleFactor(0.6)
                        Text("rest").font(plain(12)).foregroundStyle(palette.muted)
                    }
                    .padding(18)
                }
                Button("Next set", action: onDismiss).buttonStyle(InkButton(palette: palette))
            }
            .padding(.horizontal, 6)
            .padding(.bottom, 4)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.black)
            .onChange(of: remaining <= 0) { _, done in if done { onDismiss() } }
        }
    }
}

// MARK: - Summary (after finishing on the watch)

struct SummaryView: View {
    let summary: WorkoutSummary
    let palette: Palette
    let onDone: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(summary.durationText).font(big(48)).monospacedDigit().foregroundStyle(palette.text)
                        .lineLimit(1).minimumScaleFactor(0.5)
                    Text("Workout saved").font(plain(13)).foregroundStyle(palette.muted)
                }
                HStack(alignment: .top, spacing: 8) {
                    stat("\(summary.sets)", summary.sets == 1 ? "set" : "sets")
                    if summary.kcal > 0 { stat("\(summary.kcal)", "calories") }
                }
                if !summary.volumeText.isEmpty { stat(summary.volumeText, "lifted") }
                Button("Done", action: onDone).buttonStyle(InkButton(palette: palette))
            }
            .padding(.horizontal, 6)
        }
    }

    private func stat(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(value).font(big(26)).foregroundStyle(palette.text).monospacedDigit()
            Text(label).font(plain(12)).foregroundStyle(palette.muted)
        }
        .lineLimit(1).minimumScaleFactor(0.6)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Previews (Xcode canvas — iterate the UI live, no build/install)
//
// Open this file in Xcode (HaleWatch scheme) and use the canvas. These render with mock data,
// so they don't need a device, WatchConnectivity, or HealthKit. Preview code is dev-only.

#if DEBUG
private extension Snapshot {
    static func mockActive(rest: Bool = false, field: String = "weight") -> Snapshot {
        let startMs = (Date().timeIntervalSince1970 - 600) * 1000
        let restMs = rest ? (Date().timeIntervalSince1970 + 45) * 1000 : 0
        let json = """
        {"active":true,"workoutName":"Push day","startedAtMs":\(startMs),"exerciseName":"Bench Press",
        "exerciseIndex":2,"totalExercises":5,"setsDone":4,"totalSets":15,"volumeText":"4,500 lbs",
        "restEndsAtMs":\(restMs),"restTotal":60,"unitLabel":"lbs","currentField":"\(field)",
        "currentSet":{"exId":"e1","setId":"s3","setNumber":3,"side":"","weight":135,"reps":8,"prevText":"135 × 8"},
        "theme":{"accent":"#5b95ff","bg":"#0a0a0b","surface":"#161618","surfaceHigh":"#242428","text":"#f6f6f7","muted":"#a0a0a8","border":"#2a2a2e","dark":1}}
        """
        return try! JSONDecoder().decode(Snapshot.self, from: Data(json.utf8))
    }
    static func mockIdle() -> Snapshot {
        let json = """
        {"active":false,"unitLabel":"lbs","nextTemplateId":"t1","nextWorkoutName":"Pull day",
        "templates":[{"id":"t1","name":"Pull day","exerciseCount":6},{"id":"t2","name":"Leg day","exerciseCount":5},{"id":"t3","name":"Push day","exerciseCount":5}],
        "theme":{"accent":"#5b95ff","bg":"#0a0a0b","surface":"#161618","surfaceHigh":"#242428","text":"#f6f6f7","muted":"#a0a0a8","border":"#2a2a2e","dark":1}}
        """
        return try! JSONDecoder().decode(Snapshot.self, from: Data(json.utf8))
    }
}

#Preview("Entry") {
    ActiveWorkoutView(snapshot: .mockActive(), wc: WatchConnectivityManager(), workout: WorkoutManager()) { _ in }
}
#Preview("Rest") {
    ActiveWorkoutView(snapshot: .mockActive(rest: true), wc: WatchConnectivityManager(), workout: WorkoutManager()) { _ in }
}
#Preview("Start menu") {
    StartMenuView(snapshot: .mockIdle(), wc: WatchConnectivityManager(), palette: Palette(Snapshot.mockIdle().theme))
}
#Preview("Summary") {
    SummaryView(summary: WorkoutSummary(durationText: "42:10", sets: 15, volumeText: "12,400 lbs", kcal: 320), palette: Palette()) {}
}
#endif
