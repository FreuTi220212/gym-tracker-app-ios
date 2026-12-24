import SwiftUI

/// AI Glass tokens (source: design-system/tokens.css). Font sizes are scaled up for a phone.
enum Theme {
    static let ground = Color(red: 11 / 255, green: 11 / 255, blue: 13 / 255)
    static let textSub = Color.white.opacity(0.62)
    static let hairline = Color.white.opacity(0.16)
    static let fill = Color.white.opacity(0.16)
    static let accent = Color(red: 1, green: 69 / 255, blue: 58 / 255)
    static let accentStrong = Color(red: 215 / 255, green: 0, blue: 21 / 255)

    static let s1: CGFloat = 6, s2: CGFloat = 9, s3: CGFloat = 15, s4: CGFloat = 24
    static let radiusMd: CGFloat = 12, radiusLg: CGFloat = 22
}

extension View {
    func tile() -> some View {
        let shape = RoundedRectangle(cornerRadius: Theme.radiusLg, style: .continuous)
        return padding(Theme.s3)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(.ultraThinMaterial, in: shape)
            .overlay(shape.strokeBorder(Theme.hairline, lineWidth: 0.5))
    }

    func screen() -> some View {
        scrollContentBackground(.hidden).background(Theme.ground.ignoresSafeArea())
    }

    func glassRow() -> some View {
        listRowBackground(Rectangle().fill(.ultraThinMaterial)).listRowSeparatorTint(Theme.hairline)
    }
}

struct PillButton: ButtonStyle {
    var filled = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.semibold))
            .padding(.horizontal, Theme.s3).padding(.vertical, Theme.s2)
            .background(filled ? Theme.accentStrong : Theme.fill, in: Capsule())
            .foregroundStyle(.white)
            .opacity(configuration.isPressed ? 0.6 : 1)
    }
}

struct SectionLabel: View {
    let text: String
    var body: some View {
        Text(text).font(.footnote.weight(.bold)).foregroundStyle(Theme.textSub)
    }
}

@MainActor func hideKeyboard() {
    UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
}
