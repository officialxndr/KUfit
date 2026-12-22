import ActivityKit
import WidgetKit
import SwiftUI

// MARK: - Pieces

private func big(_ size: CGFloat) -> Font { .system(size: size, weight: .light, design: .rounded) }
private func strong(_ size: CGFloat) -> Font { .system(size: size, weight: .semibold, design: .rounded) }
private func plain(_ size: CGFloat) -> Font { .system(size: size, weight: .regular, design: .rounded) }

/// One tick per set, filled as sets are logged. Long workouts fall back to one smooth bar.
private struct SetTicks: View {
    let done: Int
    let total: Int
    let t: WidgetTheme
    var body: some View {
        if total > 0 && total <= 24 {
            HStack(spacing: 3) {
                ForEach(0..<total, id: \.self) { i in
                    Capsule().fill(i < done ? t.accent : Color.gray.opacity(0.35))
                }
            }
            .frame(height: 6)
        } else {
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.gray.opacity(0.35))
                    Capsule().fill(t.accent)
                        .frame(width: total > 0 ? geo.size.width * CGFloat(min(done, total)) / CGFloat(total) : 0)
                }
            }
            .frame(height: 6)
        }
    }
}

private func subline(_ st: WorkoutActivityAttributes.ContentState) -> String {
    [st.caloriesText, st.volumeText].filter { !$0.isEmpty }.joined(separator: ", ")
}

private func title(_ st: WorkoutActivityAttributes.ContentState, _ workoutName: String) -> String {
    if !st.exerciseName.isEmpty { return st.exerciseName }
    return workoutName.isEmpty ? "Workout" : workoutName
}

// MARK: - Lock Screen / banner presentation

struct WorkoutLiveActivityView: View {
    let context: ActivityViewContext<WorkoutActivityAttributes>

    var body: some View {
        let t = HaleSnapshot.load().theme
        let st = context.state
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(title(st, context.attributes.workoutName))
                        .font(big(24)).foregroundStyle(t.text).lineLimit(1).minimumScaleFactor(0.6)
                    Text(st.totalExercises > 0
                         ? "Exercise \(st.exerciseIndex) of \(st.totalExercises)"
                         : context.attributes.workoutName)
                        .font(plain(13)).foregroundStyle(t.muted).lineLimit(1)
                }
                Spacer(minLength: 0)
                VStack(alignment: .trailing, spacing: 1) {
                    if let rest = st.restEndsAt, rest > Date() {
                        // Rest: a real countdown. `timerInterval` ticks natively even on the Lock
                        // Screen / Always-On Display (the system updates it without app pushes).
                        Text(timerInterval: Date()...rest, countsDown: true)
                            .font(big(30)).monospacedDigit()
                            .multilineTextAlignment(.trailing).foregroundStyle(t.accent)
                            .lineLimit(1).minimumScaleFactor(0.7)
                        Text("rest left").font(plain(12)).foregroundStyle(t.muted)
                    } else {
                        // Elapsed: a self-updating relative duration ("3 min", "1 hr 5 min"). `.relative`
                        // both shows units AND ticks on the Lock Screen / AOD (system-updated ~once a min),
                        // so it doesn't freeze when locked the way a pushed string does.
                        Text(st.startedAt, style: .relative)
                            .font(big(22))
                            .multilineTextAlignment(.trailing).foregroundStyle(t.text)
                            .lineLimit(1).minimumScaleFactor(0.5)
                    }
                }
                .frame(maxWidth: 130, alignment: .trailing)
            }
            SetTicks(done: st.setsDone, total: st.totalSets, t: t)
            HStack {
                Text("\(st.setsDone) of \(st.totalSets) sets").font(strong(13)).foregroundStyle(t.text)
                Spacer(minLength: 8)
                Text(subline(st)).font(plain(12)).foregroundStyle(t.muted)
            }
            .lineLimit(1).minimumScaleFactor(0.7)
        }
        .padding(16)
        .activityBackgroundTint(t.bg.opacity(0.7))
        .activitySystemActionForegroundColor(t.accent)
    }
}

// MARK: - Activity widget (Lock Screen + Dynamic Island)

struct WorkoutLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: WorkoutActivityAttributes.self) { context in
            WorkoutLiveActivityView(context: context)
        } dynamicIsland: { context in
            let t = HaleSnapshot.load().theme
            let st = context.state
            // The Dynamic Island is always black, so text here is white whatever the app theme is.
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(title(st, context.attributes.workoutName))
                            .font(big(20)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.6)
                        Text("\(st.setsDone) of \(st.totalSets) sets")
                            .font(plain(12)).foregroundStyle(.white.opacity(0.65))
                    }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if let rest = st.restEndsAt, rest > Date() {
                        Text(timerInterval: Date()...rest, countsDown: true)
                            .font(big(24)).monospacedDigit()
                            .multilineTextAlignment(.trailing).frame(maxWidth: 80).foregroundStyle(t.accent)
                    } else {
                        Text(st.startedAt, style: .relative)
                            .font(big(18)).foregroundStyle(.white)
                            .multilineTextAlignment(.trailing).frame(maxWidth: 96).lineLimit(1).minimumScaleFactor(0.5)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        SetTicks(done: st.setsDone, total: st.totalSets, t: t)
                        Text(subline(st)).font(plain(12)).foregroundStyle(.white.opacity(0.65)).lineLimit(1)
                    }
                    .padding(.top, 4)
                }
            } compactLeading: {
                Image(systemName: "dumbbell.fill").foregroundStyle(t.accent)
            } compactTrailing: {
                if let rest = st.restEndsAt, rest > Date() {
                    Text(timerInterval: Date()...rest, countsDown: true)
                        .monospacedDigit().frame(maxWidth: 44).foregroundStyle(t.accent)
                } else {
                    Text(timerInterval: st.startedAt...st.startedAt.addingTimeInterval(86400), countsDown: false)
                        .monospacedDigit().frame(maxWidth: 44)
                }
            } minimal: {
                Image(systemName: "dumbbell.fill").foregroundStyle(t.accent)
            }
            .keylineTint(t.accent)
        }
    }
}
