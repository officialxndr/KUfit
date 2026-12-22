import WidgetKit
import SwiftUI

// MARK: - App Group

private let appGroup = "group.com.zanderhalverson.hale"
private let snapshotKey = "snapshot"

private func grouped(_ n: Int) -> String {
    let f = NumberFormatter()
    f.numberStyle = .decimal
    f.maximumFractionDigits = 0
    return f.string(from: NSNumber(value: n)) ?? "\(n)"
}

/// Today as the app writes it: YYYY-MM-DD in local time.
private func todayKey() -> String {
    let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: Date())
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
}

// MARK: - Theme (pushed from the app so widgets match in-app appearance)

extension Color {
    /// Parse "#rrggbb" (or "#rrggbbaa", alpha ignored). Returns nil on bad input.
    init?(hexString: String) {
        var s = hexString.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        if s.count == 8 { s = String(s.prefix(6)) }
        guard s.count == 6, let v = UInt64(s, radix: 16) else { return nil }
        self = Color(
            red: Double((v >> 16) & 0xff) / 255,
            green: Double((v >> 8) & 0xff) / 255,
            blue: Double(v & 0xff) / 255
        )
    }

    /// The same color moved toward white (`to` 1) or black (`to` 0).
    static func mixed(_ hexString: String, to: Double, by amount: Double) -> Color? {
        var s = hexString.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        guard s.count >= 6, let v = UInt64(s.prefix(6), radix: 16) else { return nil }
        func channel(_ shift: UInt64) -> Double {
            let c = Double((v >> shift) & 0xff) / 255
            return c + (to - c) * amount
        }
        return Color(red: channel(16), green: channel(8), blue: channel(0))
    }
}

struct WidgetTheme {
    var accent: Color
    /// The accent's light and deep ends, for bars that fade.
    var accentLight: Color
    var accentDeep: Color
    var dark: Bool
    var bg: Color
    var surfaceHigh: Color
    var text: Color
    var muted: Color
    var track: Color
    var protein: Color
    var carbs: Color
    var fat: Color
    /// Meal blocks, loudest to quietest, with the text color that sits on each.
    var block1: Color
    var onBlock1: Color
    var block2: Color
    var onBlock2: Color
    var block3: Color
    var onBlock3: Color

    static let fallback = WidgetTheme(
        accent: Color(hexString: "#5b95ff")!,
        accentLight: Color(hexString: "#86b1ff")!,
        accentDeep: Color(hexString: "#3c62a8")!,
        dark: true,
        bg: Color(hexString: "#0a0a0b")!,
        surfaceHigh: Color(hexString: "#242428")!,
        text: Color(hexString: "#f6f6f7")!,
        muted: Color(hexString: "#a0a0a8")!,
        track: Color(hexString: "#2a2a2e")!,
        protein: Color(hexString: "#5b95ff")!,
        carbs: Color(hexString: "#f6f6f7")!,
        fat: Color(hexString: "#a0a0a8")!,
        block1: Color(hexString: "#f6f6f7")!,
        onBlock1: Color(hexString: "#0a0a0b")!,
        block2: Color(hexString: "#b9b9c0")!,
        onBlock2: Color(hexString: "#0a0a0b")!,
        block3: Color(hexString: "#5f5f67")!,
        onBlock3: Color(hexString: "#f6f6f7")!
    )

    static func from(_ obj: [String: Any]?) -> WidgetTheme {
        guard let o = obj else { return .fallback }
        let f = WidgetTheme.fallback
        func c(_ k: String, _ fb: Color) -> Color {
            if let s = o[k] as? String, let col = Color(hexString: s) { return col }
            return fb
        }
        let accentHex = (o["accent"] as? String) ?? "#5b95ff"
        return WidgetTheme(
            accent: c("accent", f.accent),
            accentLight: Color.mixed(accentHex, to: 1, by: 0.25) ?? f.accentLight,
            accentDeep: Color.mixed(accentHex, to: 0, by: 0.34) ?? f.accentDeep,
            dark: ((o["dark"] as? NSNumber)?.intValue ?? 1) == 1,
            bg: c("bg", f.bg),
            surfaceHigh: c("surfaceHigh", f.surfaceHigh),
            text: c("text", f.text),
            muted: c("muted", f.muted),
            track: c("track", f.track),
            protein: c("protein", f.protein),
            carbs: c("carbs", f.carbs),
            fat: c("fat", f.fat),
            block1: c("block1", f.block1),
            onBlock1: c("onBlock1", f.onBlock1),
            block2: c("block2", f.block2),
            onBlock2: c("onBlock2", f.onBlock2),
            block3: c("block3", f.block3),
            onBlock3: c("onBlock3", f.onBlock3)
        )
    }
}

// MARK: - Snapshot

struct HaleSnapshot {
    // Nutrition
    var caloriesLeft = 0, calorieTarget = 0, caloriesConsumed = 0
    var proteinConsumed = 0, proteinTarget = 0
    var carbsConsumed = 0, carbsTarget = 0
    var fatConsumed = 0, fatTarget = 0
    /// Calories per meal today: breakfast, lunch, dinner, snacks.
    var mealSeries: [Double] = []
    // Health
    var weightDisplay = "", bodyFatDisplay = "", weightTrend = "", goalWeightDisplay = ""
    var leanMassDisplay = "", fatMassDisplay = ""
    var bodyFatPct = 0.0
    // Workout
    var nextWorkout = "", nextWorkoutExercises = 0
    var lastWorkout = "", lastWorkoutAgo = ""
    var workoutsThisWeek = 0, weeklySets = 0, weeklyVolumeDisplay = ""
    var volumeSeries: [Double] = []
    var theme = WidgetTheme.fallback

    static let placeholder: HaleSnapshot = {
        var s = HaleSnapshot()
        s.caloriesLeft = 1240; s.calorieTarget = 2200; s.caloriesConsumed = 960
        s.proteinConsumed = 78; s.proteinTarget = 160
        s.carbsConsumed = 140; s.carbsTarget = 220
        s.fatConsumed = 42; s.fatTarget = 70
        s.mealSeries = [410, 550, 0, 0]
        s.weightDisplay = "181.4 lbs"; s.bodyFatDisplay = "18.4% body fat"; s.bodyFatPct = 18.4
        s.weightTrend = "Down 0.6 lbs a week"; s.goalWeightDisplay = "Goal 175 lbs"
        s.leanMassDisplay = "Lean 148 lbs"; s.fatMassDisplay = "Fat 33.4 lbs"
        s.nextWorkout = "Push day"; s.nextWorkoutExercises = 5
        s.lastWorkout = "Leg day"; s.lastWorkoutAgo = "2 days ago"
        s.workoutsThisWeek = 3; s.weeklySets = 38; s.weeklyVolumeDisplay = "12.4k lbs"
        s.volumeSeries = [0, 8200, 0, 11000, 0, 9400, 12400]
        return s
    }()

    static func load() -> HaleSnapshot {
        guard let d = UserDefaults(suiteName: appGroup),
              let data = d.data(forKey: snapshotKey),
              let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        else { return HaleSnapshot() }

        func i(_ k: String) -> Int { (o[k] as? NSNumber)?.intValue ?? 0 }
        func s(_ k: String) -> String { (o[k] as? String) ?? "" }
        func dbl(_ k: String) -> Double { (o[k] as? NSNumber)?.doubleValue ?? 0 }
        func arr(_ k: String) -> [Double] { (o[k] as? [Any])?.compactMap { ($0 as? NSNumber)?.doubleValue } ?? [] }

        var snap = HaleSnapshot()
        snap.caloriesLeft = i("caloriesLeft")
        snap.calorieTarget = i("calorieTarget")
        snap.caloriesConsumed = i("caloriesConsumed")
        snap.proteinConsumed = i("proteinConsumed"); snap.proteinTarget = i("proteinTarget")
        snap.carbsConsumed = i("carbsConsumed"); snap.carbsTarget = i("carbsTarget")
        snap.fatConsumed = i("fatConsumed"); snap.fatTarget = i("fatTarget")
        snap.mealSeries = arr("mealSeries")
        // The app only writes this when it runs, so after midnight yesterday's food would still
        // show. Start the new day empty until the app writes again.
        let day = s("day")
        if !day.isEmpty && day != todayKey() {
            snap.caloriesConsumed = 0; snap.caloriesLeft = snap.calorieTarget
            snap.proteinConsumed = 0; snap.carbsConsumed = 0; snap.fatConsumed = 0
            snap.mealSeries = []
        }
        snap.weightDisplay = s("weightDisplay")
        snap.bodyFatDisplay = s("bodyFatDisplay")
        snap.bodyFatPct = dbl("bodyFatPct")
        snap.weightTrend = s("weightTrend")
        snap.goalWeightDisplay = s("goalWeightDisplay")
        snap.leanMassDisplay = s("leanMassDisplay")
        snap.fatMassDisplay = s("fatMassDisplay")
        snap.nextWorkout = s("nextWorkout"); snap.nextWorkoutExercises = i("nextWorkoutExercises")
        snap.lastWorkout = s("lastWorkout"); snap.lastWorkoutAgo = s("lastWorkoutAgo")
        snap.workoutsThisWeek = i("workoutsThisWeek")
        snap.weeklySets = i("weeklySets")
        snap.weeklyVolumeDisplay = s("weeklyVolumeDisplay")
        snap.volumeSeries = arr("volumeSeries")
        snap.theme = WidgetTheme.from(o["theme"] as? [String: Any])
        return snap
    }
}

// MARK: - Timeline

struct SimpleEntry: TimelineEntry {
    let date: Date
    let snapshot: HaleSnapshot
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> SimpleEntry {
        SimpleEntry(date: Date(), snapshot: .placeholder)
    }
    func getSnapshot(in context: Context, completion: @escaping (SimpleEntry) -> Void) {
        completion(SimpleEntry(date: Date(), snapshot: context.isPreview ? .placeholder : HaleSnapshot.load()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<SimpleEntry>) -> Void) {
        let entry = SimpleEntry(date: Date(), snapshot: HaleSnapshot.load())
        let hour = Date().addingTimeInterval(3600)
        // Also refresh just after midnight so the new day starts fresh.
        let midnight = Calendar.current.startOfDay(for: Date().addingTimeInterval(86400)).addingTimeInterval(60)
        let next = min(hour, midnight)
        completion(Timeline(entries: [entry], policy: .after(next)))
    }
}

// MARK: - Reusable pieces
//
// The app's look in WidgetKit: near-black with the accent glowing in from the top right, one giant thin
// number with a plain caption, blocks that fade a little into the accent, and the accent kept for data.
// Set in the app's own Fredoka: the .ttf files sit in this folder and Info.plist lists them. The names
// are the fonts' PostScript names. The Live Activity uses these three as well.

func big(_ size: CGFloat) -> Font { .custom("Fredoka-Light", fixedSize: size) }
func strong(_ size: CGFloat) -> Font { .custom("Fredoka-Medium", fixedSize: size) }
func plain(_ size: CGFloat) -> Font { .custom("Fredoka-Regular", fixedSize: size) }

/// The page color with the accent shining in from the top right corner, like every page in the app.
struct Glow: View {
    var t: WidgetTheme
    var body: some View {
        GeometryReader { geo in
            ZStack {
                t.bg
                RadialGradient(
                    stops: [
                        .init(color: t.accent.opacity(t.dark ? 0.42 : 0.2), location: 0),
                        .init(color: t.accent.opacity(t.dark ? 0.14 : 0.07), location: 0.48),
                        .init(color: t.accent.opacity(0), location: 1),
                    ],
                    center: UnitPoint(x: 0.82, y: 0),
                    startRadius: 0,
                    endRadius: max(geo.size.width, geo.size.height) * 0.8
                )
            }
        }
    }
}

/// A wash of the accent across a shape, left to right.
private func wash(_ t: WidgetTheme, _ from: Double, _ to: Double) -> LinearGradient {
    LinearGradient(colors: [t.accent.opacity(from), t.accent.opacity(to)], startPoint: .leading, endPoint: .trailing)
}

/// Solid accent, deep to light, for progress lines and bars.
func accentFade(_ t: WidgetTheme, _ start: UnitPoint, _ end: UnitPoint) -> LinearGradient {
    LinearGradient(colors: [t.accentDeep, t.accentLight], startPoint: start, endPoint: end)
}

private func plural(_ n: Int, _ one: String) -> String { n == 1 ? "1 \(one)" : "\(n) \(one)s" }

/// "181.4 lbs" as its number and its unit, so the number can be set large.
private func splitUnit(_ display: String) -> (number: String, unit: String) {
    guard let i = display.lastIndex(of: " ") else { return (display, "") }
    return (String(display[..<i]), String(display[display.index(after: i)...]))
}

/// A giant thin number, with an optional small unit beside it and a caption below.
private struct BigNumber: View {
    var number: String
    var unit: String = ""
    var caption: String = ""
    var size: CGFloat
    var t: WidgetTheme
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(number).font(big(size)).foregroundStyle(t.text)
                    .lineLimit(1).minimumScaleFactor(0.5)
                if !unit.isEmpty {
                    Text(unit).font(plain(size > 40 ? 15 : 12)).foregroundStyle(t.muted).lineLimit(1)
                }
            }
            if !caption.isEmpty {
                Text(caption).font(plain(12)).foregroundStyle(t.muted).lineLimit(1).minimumScaleFactor(0.8)
            }
        }
    }
}

private func caloriesCaption(_ s: HaleSnapshot) -> String {
    if s.calorieTarget <= 0 { return "calories today" }
    return s.caloriesLeft >= 0 ? "calories left" : "calories over"
}

/// Left to eat, or over by, or eaten when there's no target.
private func caloriesNumber(_ s: HaleSnapshot) -> String {
    s.calorieTarget > 0 ? grouped(abs(s.caloriesLeft)) : grouped(s.caloriesConsumed)
}

private func caloriesFraction(_ s: HaleSnapshot) -> Double {
    s.calorieTarget > 0 ? min(1, max(0, Double(s.caloriesConsumed) / Double(s.calorieTarget))) : 0
}

/// What's left to eat, large, with what's been eaten beside it.
private struct CaloriesPair: View {
    let s: HaleSnapshot
    var size: CGFloat
    var body: some View {
        HStack(alignment: .bottom, spacing: 10) {
            BigNumber(number: caloriesNumber(s), caption: s.calorieTarget <= 0 ? "eaten" : (s.caloriesLeft >= 0 ? "left" : "over"),
                      size: size, t: s.theme)
                .layoutPriority(1)
            if s.calorieTarget > 0 {
                BigNumber(number: grouped(s.caloriesConsumed), caption: "eaten", size: (size * 0.58).rounded(), t: s.theme)
            }
        }
    }
}

/// The three macros in a narrow space: grams, the name, and a thin bar toward the target.
private struct MiniMacros: View {
    let s: HaleSnapshot
    var body: some View {
        let t = s.theme
        return HStack(spacing: 7) {
            one("Protein", s.proteinConsumed, s.proteinTarget, AnyShapeStyle(accentFade(t, .leading, .trailing)))
            one("Carbs", s.carbsConsumed, s.carbsTarget, AnyShapeStyle(t.carbs))
            one("Fat", s.fatConsumed, s.fatTarget, AnyShapeStyle(t.fat))
        }
    }

    private func one(_ label: String, _ value: Int, _ target: Int, _ fill: AnyShapeStyle) -> some View {
        let frac: CGFloat = target > 0 ? min(1, CGFloat(value) / CGFloat(target)) : 0
        return VStack(alignment: .leading, spacing: 0) {
            Text("\(value)g").font(strong(12)).foregroundStyle(s.theme.text)
            Text(label).font(plain(10)).foregroundStyle(s.theme.muted)
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(s.theme.track)
                    if value > 0 { Capsule().fill(fill).frame(width: max(4, geo.size.width * frac)) }
                }
            }
            .frame(height: 4)
            .padding(.top, 3)
        }
        .lineLimit(1).minimumScaleFactor(0.7)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// The day as one bar: a block per meal, as wide as its share, then what is left as an accent wash.
private struct MealBlocks: View {
    let s: HaleSnapshot
    var height: CGFloat
    var labels: Bool = false

    private struct Item: Identifiable {
        let id: Int
        let label: String
        let value: Double
        let open: Bool
    }

    private var items: [Item] {
        let names = ["Breakfast", "Lunch", "Dinner", "Snacks"]
        var out: [Item] = []
        for (i, v) in s.mealSeries.enumerated() where v > 0 && i < names.count {
            out.append(Item(id: i, label: names[i], value: v, open: false))
        }
        if s.calorieTarget > 0 && s.caloriesLeft > 0 {
            out.append(Item(id: 9, label: "Left", value: Double(s.caloriesLeft), open: true))
        }
        return out
    }

    private func shade(_ index: Int) -> (Color, Color) {
        let t = s.theme
        switch index % 4 {
        case 0: return (t.block1, t.onBlock1)
        case 2: return (t.block3, t.onBlock3)
        default: return (t.block2, t.onBlock2)
        }
    }

    /// Rounder at the two ends of the row than between blocks.
    private func blockShape(first: Bool, last: Bool) -> UnevenRoundedRectangle {
        let outer: CGFloat = labels ? 13 : 9, inner: CGFloat = 5
        return UnevenRoundedRectangle(
            topLeadingRadius: first ? outer : inner, bottomLeadingRadius: first ? outer : inner,
            bottomTrailingRadius: last ? outer : inner, topTrailingRadius: last ? outer : inner,
            style: .continuous
        )
    }

    var body: some View {
        GeometryReader { geo in
            let list = items
            let total = max(1, list.reduce(0) { $0 + $1.value })
            let gaps = CGFloat(max(0, list.count - 1)) * 3
            let minW: CGFloat = labels ? 34 : 8
            let flexible = max(0, geo.size.width - gaps - minW * CGFloat(list.count))
            HStack(spacing: 3) {
                ForEach(Array(list.enumerated()), id: \.element.id) { index, item in
                    let pair = shade(index)
                    let width = minW + flexible * CGFloat(item.value / total)
                    ZStack(alignment: .leading) {
                        let shape = blockShape(first: index == 0, last: index == list.count - 1)
                        shape.fill(item.open ? s.theme.accent.opacity(0.2) : pair.0)
                        shape.fill(item.open ? wash(s.theme, 0.16, 0) : wash(s.theme, 0, 0.2))
                        if labels {
                            VStack(alignment: .leading, spacing: 0) {
                                Text(grouped(Int(item.value))).font(strong(13))
                                if width > 58 { Text(item.label).font(plain(10)) }
                            }
                            .foregroundStyle(item.open ? s.theme.accent : pair.1)
                            .lineLimit(1).minimumScaleFactor(0.6)
                            .padding(.horizontal, 6)
                        }
                    }
                    .frame(width: width)
                }
            }
        }
        .frame(height: height)
    }
}

/// One macro: what you've had over a thin bar. "Protein 78" reads without a legend.
private struct MacroColumn: View {
    var label: String
    var value: Int
    var target: Int
    /// Nil draws it in the accent, fading.
    var color: Color?
    var t: WidgetTheme
    var body: some View {
        let frac: CGFloat = target > 0 ? min(1, CGFloat(value) / CGFloat(target)) : 0
        return VStack(alignment: .leading, spacing: 3) {
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(label).font(plain(11)).foregroundStyle(t.muted)
                Text("\(value)").font(strong(12)).foregroundStyle(t.text)
            }
            .lineLimit(1).minimumScaleFactor(0.7)
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(t.track)
                    if value > 0 {
                        Capsule()
                            .fill(color.map { AnyShapeStyle($0) } ?? AnyShapeStyle(accentFade(t, .leading, .trailing)))
                            .frame(width: max(4, geo.size.width * frac))
                    }
                }
            }
            .frame(height: 4)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct MacroColumns: View {
    let s: HaleSnapshot
    var body: some View {
        let t = s.theme
        return HStack(spacing: 10) {
            MacroColumn(label: "Protein", value: s.proteinConsumed, target: s.proteinTarget, color: nil, t: t)
            MacroColumn(label: "Carbs", value: s.carbsConsumed, target: s.carbsTarget, color: t.carbs, t: t)
            MacroColumn(label: "Fat", value: s.fatConsumed, target: s.fatTarget, color: t.fat, t: t)
        }
    }
}

/// Volume per day, oldest to today. Today is the accent; the other days stay neutral.
private struct WeekColumns: View {
    var values: [Double]
    var t: WidgetTheme
    private func columnFill(_ v: Double, today: Bool) -> AnyShapeStyle {
        if v <= 0 { return AnyShapeStyle(t.track) }
        return today ? AnyShapeStyle(accentFade(t, .bottom, .top)) : AnyShapeStyle(t.block2)
    }
    var body: some View {
        GeometryReader { geo in
            let maxV = max(values.max() ?? 1, 0.0001)
            HStack(alignment: .bottom, spacing: 4) {
                ForEach(Array(values.enumerated()), id: \.offset) { i, v in
                    RoundedRectangle(cornerRadius: 4, style: .continuous)
                        .fill(columnFill(v, today: i == values.count - 1))
                        .frame(height: v > 0 ? max(6, geo.size.height * CGFloat(v / maxV)) : 4)
                        .frame(maxWidth: .infinity)
                }
            }
            .frame(maxHeight: .infinity, alignment: .bottom)
        }
    }
}

/// Seven ticks, one per day of the last week; a trained day is filled.
private struct WeekTicks: View {
    var values: [Double]
    var t: WidgetTheme
    var body: some View {
        HStack(spacing: 3) {
            ForEach(0..<7, id: \.self) { i in
                Capsule()
                    .fill(i < values.count && values[i] > 0 ? t.accent : t.track)
                    .frame(height: 6)
            }
        }
    }
}

private struct Hairline: View {
    var t: WidgetTheme
    var body: some View { Rectangle().fill(t.track).frame(height: 1) }
}

private func homeBackground(_ family: WidgetFamily, _ t: WidgetTheme) -> some View {
    Group {
        if family == .systemSmall || family == .systemMedium { Glow(t: t) } else { Color.clear }
    }
}

// MARK: - Food widget

private struct SmallFood: View {
    let s: HaleSnapshot
    var t: WidgetTheme { s.theme }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            CaloriesPair(s: s, size: 36)
            Spacer(minLength: 0)
            MealBlocks(s: s, height: 18)
            MiniMacros(s: s)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

private struct MediumFood: View {
    let s: HaleSnapshot
    var t: WidgetTheme { s.theme }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            CaloriesPair(s: s, size: 44)
            Spacer(minLength: 0)
            MealBlocks(s: s, height: 38, labels: true)
            MacroColumns(s: s)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

private struct FoodCircular: View {
    let s: HaleSnapshot
    var body: some View {
        Gauge(value: caloriesFraction(s), in: 0...1) {
            Text("cal")
        } currentValueLabel: {
            Text(caloriesNumber(s)).font(plain(17)).minimumScaleFactor(0.5)
        }
        .gaugeStyle(.accessoryCircularCapacity)
        .widgetAccentable()
    }
}

private struct FoodRectangular: View {
    let s: HaleSnapshot
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(caloriesNumber(s)).font(plain(24)).widgetAccentable()
                Text(caloriesCaption(s)).font(plain(12)).foregroundStyle(.secondary)
            }
            .lineLimit(1).minimumScaleFactor(0.7)
            ProgressView(value: caloriesFraction(s)).widgetAccentable()
            Text("Protein \(s.proteinConsumed)  Carbs \(s.carbsConsumed)  Fat \(s.fatConsumed)")
                .font(plain(12)).lineLimit(1).minimumScaleFactor(0.7)
        }
    }
}

private struct FoodInline: View {
    let s: HaleSnapshot
    var body: some View {
        Label("\(caloriesNumber(s)) \(caloriesCaption(s))", systemImage: "fork.knife")
    }
}

struct FoodWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: Provider.Entry
    var s: HaleSnapshot { entry.snapshot }
    var body: some View {
        content.containerBackground(for: .widget) { homeBackground(family, s.theme) }
    }
    @ViewBuilder private var content: some View {
        switch family {
        case .systemSmall: SmallFood(s: s)
        case .systemMedium: MediumFood(s: s)
        case .accessoryCircular: FoodCircular(s: s)
        case .accessoryRectangular: FoodRectangular(s: s)
        case .accessoryInline: FoodInline(s: s)
        default: SmallFood(s: s)
        }
    }
}

// MARK: - Train widget

/// The next workout, or the best thing to say when none is planned.
private func trainTitle(_ s: HaleSnapshot) -> String {
    if !s.nextWorkout.isEmpty { return s.nextWorkout }
    return s.lastWorkout.isEmpty ? "Start a workout" : s.lastWorkout
}

private func trainCaption(_ s: HaleSnapshot) -> String {
    if !s.nextWorkout.isEmpty {
        return s.nextWorkoutExercises > 0 ? "Up next, \(plural(s.nextWorkoutExercises, "exercise"))" : "Up next"
    }
    return s.lastWorkout.isEmpty ? "Open Hale to begin" : "Last workout, \(s.lastWorkoutAgo)"
}

private struct SmallWorkout: View {
    let s: HaleSnapshot
    var t: WidgetTheme { s.theme }
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            VStack(alignment: .leading, spacing: 1) {
                Text(trainTitle(s)).font(big(25)).foregroundStyle(t.text).lineLimit(2).minimumScaleFactor(0.7)
                Text(trainCaption(s)).font(plain(12)).foregroundStyle(t.muted).lineLimit(1).minimumScaleFactor(0.7)
            }
            Spacer(minLength: 0)
            WeekTicks(values: s.volumeSeries, t: t)
            Text("\(plural(s.workoutsThisWeek, "workout")) this week")
                .font(plain(11)).foregroundStyle(t.muted).lineLimit(1).minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

private struct MediumWorkout: View {
    let s: HaleSnapshot
    var t: WidgetTheme { s.theme }
    var body: some View {
        HStack(alignment: .top, spacing: 18) {
            VStack(alignment: .leading, spacing: 1) {
                Text(trainTitle(s)).font(big(28)).foregroundStyle(t.text).lineLimit(2).minimumScaleFactor(0.7)
                Text(trainCaption(s)).font(plain(12)).foregroundStyle(t.muted).lineLimit(1).minimumScaleFactor(0.7)
                Spacer(minLength: 0)
                if !s.nextWorkout.isEmpty && !s.lastWorkout.isEmpty {
                    Text("Last: \(s.lastWorkout), \(s.lastWorkoutAgo)")
                        .font(plain(11)).foregroundStyle(t.muted).lineLimit(1).minimumScaleFactor(0.8)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            VStack(alignment: .leading, spacing: 6) {
                WeekColumns(values: s.volumeSeries, t: t)
                Text("\(plural(s.workoutsThisWeek, "workout")), \(plural(s.weeklySets, "set"))")
                    .font(strong(12)).foregroundStyle(t.text)
                Text(s.weeklyVolumeDisplay.isEmpty ? "this week" : "\(s.weeklyVolumeDisplay) this week")
                    .font(plain(11)).foregroundStyle(t.muted)
            }
            .lineLimit(1).minimumScaleFactor(0.7)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

private struct WorkoutCircular: View {
    let s: HaleSnapshot
    var body: some View {
        Gauge(value: Double(min(s.workoutsThisWeek, 7)), in: 0...7) {
            Image(systemName: "dumbbell.fill")
        } currentValueLabel: {
            Text("\(s.workoutsThisWeek)").font(plain(21))
        }
        .gaugeStyle(.accessoryCircularCapacity)
        .widgetAccentable()
    }
}

private struct WorkoutRectangular: View {
    let s: HaleSnapshot
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(trainTitle(s)).font(plain(18))
                .widgetAccentable().lineLimit(1).minimumScaleFactor(0.7)
            Text(trainCaption(s)).font(plain(12)).lineLimit(1).minimumScaleFactor(0.7)
            Text("\(plural(s.workoutsThisWeek, "workout")) this week")
                .font(plain(12)).foregroundStyle(.secondary).lineLimit(1)
        }
    }
}

private struct WorkoutInline: View {
    let s: HaleSnapshot
    var body: some View {
        Label(s.nextWorkout.isEmpty ? "\(plural(s.workoutsThisWeek, "workout")) this week" : "Next: \(s.nextWorkout)",
              systemImage: "dumbbell.fill")
    }
}

struct WorkoutWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: Provider.Entry
    var s: HaleSnapshot { entry.snapshot }
    var body: some View {
        content.containerBackground(for: .widget) { homeBackground(family, s.theme) }
    }
    @ViewBuilder private var content: some View {
        switch family {
        case .systemSmall: SmallWorkout(s: s)
        case .systemMedium: MediumWorkout(s: s)
        case .accessoryCircular: WorkoutCircular(s: s)
        case .accessoryRectangular: WorkoutRectangular(s: s)
        case .accessoryInline: WorkoutInline(s: s)
        default: SmallWorkout(s: s)
        }
    }
}

// MARK: - Body widget

private struct WeightNumber: View {
    let s: HaleSnapshot
    var size: CGFloat
    var body: some View {
        let w = splitUnit(s.weightDisplay)
        return BigNumber(number: s.weightDisplay.isEmpty ? "–" : w.number, unit: w.unit,
                         caption: s.weightDisplay.isEmpty ? "No weight yet" : (s.weightTrend.isEmpty ? "Weight" : s.weightTrend),
                         size: size, t: s.theme)
    }
}

/// Lean and fat as two solid blocks, split by body-fat percent.
private struct BodySplit: View {
    let s: HaleSnapshot
    var height: CGFloat
    var body: some View {
        let t = s.theme
        let fat = CGFloat(min(80, max(5, s.bodyFatPct)) / 100)
        let lean = UnevenRoundedRectangle(topLeadingRadius: 13, bottomLeadingRadius: 13, bottomTrailingRadius: 5, topTrailingRadius: 5, style: .continuous)
        let rest = UnevenRoundedRectangle(topLeadingRadius: 5, bottomLeadingRadius: 5, bottomTrailingRadius: 13, topTrailingRadius: 13, style: .continuous)
        return GeometryReader { geo in
            HStack(spacing: 3) {
                ZStack(alignment: .leading) {
                    lean.fill(t.block1)
                    lean.fill(wash(t, 0, 0.2))
                    label(s.leanMassDisplay, t.onBlock1)
                }
                ZStack(alignment: .leading) {
                    rest.fill(t.accent.opacity(0.26))
                    label(s.fatMassDisplay, t.accent)
                }
                .frame(width: max(64, geo.size.width * fat))
            }
        }
        .frame(height: height)
    }

    private func label(_ text: String, _ color: Color) -> some View {
        Text(text).font(strong(12)).foregroundStyle(color)
            .lineLimit(1).minimumScaleFactor(0.6).padding(.horizontal, 7)
    }
}

private struct SmallHealth: View {
    let s: HaleSnapshot
    var t: WidgetTheme { s.theme }
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            WeightNumber(s: s, size: 44)
            Spacer(minLength: 0)
            if !s.bodyFatDisplay.isEmpty {
                Text(s.bodyFatDisplay).font(strong(13)).foregroundStyle(t.text)
            }
            if !s.goalWeightDisplay.isEmpty {
                Text(s.goalWeightDisplay).font(plain(12)).foregroundStyle(t.muted)
            }
        }
        .lineLimit(1).minimumScaleFactor(0.7)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

private struct MediumHealth: View {
    let s: HaleSnapshot
    var t: WidgetTheme { s.theme }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top) {
                WeightNumber(s: s, size: 48)
                Spacer(minLength: 8)
                if s.bodyFatPct > 0 {
                    BigNumber(number: "\(Int(s.bodyFatPct.rounded()))", unit: "%", caption: "body fat", size: 30, t: t)
                        .fixedSize()
                }
            }
            Spacer(minLength: 0)
            if !s.leanMassDisplay.isEmpty { BodySplit(s: s, height: 34) }
            if !s.goalWeightDisplay.isEmpty {
                Text(s.goalWeightDisplay).font(plain(12)).foregroundStyle(t.muted).lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

private struct HealthCircular: View {
    let s: HaleSnapshot
    var body: some View {
        let w = splitUnit(s.weightDisplay)
        return ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
                Text(s.weightDisplay.isEmpty ? "–" : w.number)
                    .font(plain(18))
                    .minimumScaleFactor(0.5).lineLimit(1).widgetAccentable()
                Text(w.unit).font(plain(10))
            }
            .padding(4)
        }
    }
}

private struct HealthRectangular: View {
    let s: HaleSnapshot
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(s.weightDisplay.isEmpty ? "No weight yet" : s.weightDisplay)
                .font(plain(20)).widgetAccentable()
            if !s.weightTrend.isEmpty { Text(s.weightTrend).font(plain(12)) }
            if !s.bodyFatDisplay.isEmpty {
                Text(s.bodyFatDisplay).font(plain(12)).foregroundStyle(.secondary)
            } else if !s.goalWeightDisplay.isEmpty {
                Text(s.goalWeightDisplay).font(plain(12)).foregroundStyle(.secondary)
            }
        }
        .lineLimit(1).minimumScaleFactor(0.7)
    }
}

private struct HealthInline: View {
    let s: HaleSnapshot
    var body: some View {
        Label(s.weightDisplay.isEmpty ? "No weight yet"
              : (s.bodyFatDisplay.isEmpty ? s.weightDisplay : "\(s.weightDisplay), \(s.bodyFatDisplay)"),
              systemImage: "scalemass.fill")
    }
}

struct HealthWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: Provider.Entry
    var s: HaleSnapshot { entry.snapshot }
    var body: some View {
        content.containerBackground(for: .widget) { homeBackground(family, s.theme) }
    }
    @ViewBuilder private var content: some View {
        switch family {
        case .systemSmall: SmallHealth(s: s)
        case .systemMedium: MediumHealth(s: s)
        case .accessoryCircular: HealthCircular(s: s)
        case .accessoryRectangular: HealthRectangular(s: s)
        case .accessoryInline: HealthInline(s: s)
        default: SmallHealth(s: s)
        }
    }
}

// MARK: - Today widget (all three sections)

/// The workout to show in a word or two, and what it is.
private func trainShort(_ s: HaleSnapshot) -> (label: String, name: String) {
    if !s.nextWorkout.isEmpty { return ("Up next", s.nextWorkout) }
    if !s.lastWorkout.isEmpty { return ("Last", s.lastWorkout) }
    return ("Workout", "–")
}

/// One tile: calories left and eaten, the macros, then weight with body fat, then the next workout.
private struct SmallOverview: View {
    let s: HaleSnapshot
    var t: WidgetTheme { s.theme }
    var body: some View {
        let train = trainShort(s)
        return VStack(alignment: .leading, spacing: 0) {
            CaloriesPair(s: s, size: 30)
            Spacer(minLength: 3)
            MealBlocks(s: s, height: 7)
            Spacer(minLength: 3)
            HStack(spacing: 0) {
                macro(s.proteinConsumed, "P")
                Spacer(minLength: 4)
                macro(s.carbsConsumed, "C")
                Spacer(minLength: 4)
                macro(s.fatConsumed, "F")
            }
            Spacer(minLength: 3)
            line(Text(s.weightDisplay.isEmpty ? "No weight yet" : s.weightDisplay).font(strong(12)).foregroundColor(t.text),
                 Text(s.bodyFatPct > 0 ? "\(percent(s)) fat" : "").font(strong(12)).foregroundColor(t.text))
            Spacer(minLength: 3)
            line(Text(train.label).font(plain(11)).foregroundColor(t.muted),
                 Text(train.name).font(strong(12)).foregroundColor(t.text))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func macro(_ grams: Int, _ letter: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 1) {
            Text("\(grams)").font(strong(12)).foregroundStyle(t.text)
            Text(letter).font(plain(11)).foregroundStyle(t.muted)
        }
        .lineLimit(1)
    }

    private func line(_ left: Text, _ right: Text) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            left.fixedSize()
            Spacer(minLength: 0)
            right.minimumScaleFactor(0.7)
        }
        .lineLimit(1)
    }
}

/// "18.4%", or "18%" when it's a whole number.
private func percent(_ s: HaleSnapshot) -> String {
    let whole = s.bodyFatPct.rounded()
    return abs(s.bodyFatPct - whole) < 0.05 ? "\(Int(whole))%" : String(format: "%.1f%%", s.bodyFatPct)
}

/// One row: food, body and training side by side. Food gets the most room because it says the most.
private struct MediumOverview: View {
    let s: HaleSnapshot
    var t: WidgetTheme { s.theme }
    var body: some View {
        let weight = splitUnit(s.weightDisplay)
        return HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 0) {
                CaloriesPair(s: s, size: 30)
                Spacer(minLength: 4)
                MealBlocks(s: s, height: 14)
                Spacer(minLength: 4)
                MiniMacros(s: s)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            divider
            VStack(alignment: .leading, spacing: 0) {
                BigNumber(number: s.weightDisplay.isEmpty ? "–" : weight.number,
                          caption: s.weightDisplay.isEmpty ? "weight" : weight.unit, size: 26, t: t)
                Spacer(minLength: 4)
                BigNumber(number: s.bodyFatPct > 0 ? percent(s) : "–", caption: "body fat", size: 26, t: t)
            }
            .frame(width: 66, alignment: .topLeading)
            .frame(maxHeight: .infinity)
            divider
            VStack(alignment: .leading, spacing: 0) {
                Text(trainTitle(s)).font(big(18)).foregroundStyle(t.text).lineLimit(2).minimumScaleFactor(0.7)
                Text(s.nextWorkout.isEmpty ? (s.lastWorkout.isEmpty ? "" : s.lastWorkoutAgo) : "Up next")
                    .font(plain(12)).foregroundStyle(t.muted).lineLimit(1).minimumScaleFactor(0.7)
                Spacer(minLength: 4)
                WeekColumns(values: s.volumeSeries, t: t).frame(height: 26)
                Text("\(s.workoutsThisWeek) this week").font(plain(11)).foregroundStyle(t.text)
                    .lineLimit(1).minimumScaleFactor(0.7).padding(.top, 5)
            }
            .frame(width: 74, alignment: .topLeading)
            .frame(maxHeight: .infinity)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var divider: some View { Rectangle().fill(t.track).frame(width: 1) }
}

private struct LargeOverview: View {
    let s: HaleSnapshot
    var t: WidgetTheme { s.theme }
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            CaloriesPair(s: s, size: 54)
            MealBlocks(s: s, height: 40, labels: true)
            MacroColumns(s: s)
            Spacer(minLength: 0)
            Hairline(t: t)
            HStack(alignment: .bottom, spacing: 16) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(trainTitle(s)).font(big(22)).foregroundStyle(t.text)
                    Text(trainCaption(s)).font(plain(12)).foregroundStyle(t.muted)
                }
                .lineLimit(1).minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, alignment: .leading)
                WeekColumns(values: s.volumeSeries, t: t).frame(width: 104, height: 38)
            }
            Hairline(t: t)
            HStack(alignment: .bottom) {
                WeightNumber(s: s, size: 30)
                Spacer(minLength: 8)
                VStack(alignment: .trailing, spacing: 1) {
                    if !s.bodyFatDisplay.isEmpty {
                        Text(s.bodyFatDisplay).font(strong(12)).foregroundStyle(t.text)
                    }
                    if !s.goalWeightDisplay.isEmpty {
                        Text(s.goalWeightDisplay).font(plain(12)).foregroundStyle(t.muted)
                    }
                }
                .lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct OverviewWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: Provider.Entry
    var s: HaleSnapshot { entry.snapshot }
    var body: some View {
        Group {
            switch family {
            case .systemSmall: SmallOverview(s: s)
            case .systemMedium: MediumOverview(s: s)
            default: LargeOverview(s: s)
            }
        }
        .containerBackground(for: .widget) { Glow(t: s.theme) }
    }
}

// MARK: - Widgets
//
// The `kind` strings identify widgets people already placed, so they never change.

private let sectionFamilies: [WidgetFamily] = [
    .systemSmall, .systemMedium,
    .accessoryCircular, .accessoryRectangular, .accessoryInline,
]

struct FoodWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "HaleFoodWidget", provider: Provider()) { entry in
            FoodWidgetView(entry: entry)
        }
        .configurationDisplayName("Food")
        .description("Calories left, your meals and your macros.")
        .supportedFamilies(sectionFamilies)
    }
}

struct WorkoutWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "HaleWorkoutWidget", provider: Provider()) { entry in
            WorkoutWidgetView(entry: entry)
        }
        .configurationDisplayName("Train")
        .description("Your next workout and your week so far.")
        .supportedFamilies(sectionFamilies)
    }
}

struct HealthWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "HaleHealthWidget", provider: Provider()) { entry in
            HealthWidgetView(entry: entry)
        }
        .configurationDisplayName("Body")
        .description("Your weight, body fat and trend.")
        .supportedFamilies(sectionFamilies)
    }
}

struct OverviewWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "HaleOverviewWidget", provider: Provider()) { entry in
            OverviewWidgetView(entry: entry)
        }
        .configurationDisplayName("Today")
        .description("Food, training and body in one place.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

@main
struct HaleWidgetBundle: WidgetBundle {
    var body: some Widget {
        FoodWidget()
        WorkoutWidget()
        HealthWidget()
        OverviewWidget()
        WorkoutLiveActivity()
    }
}
