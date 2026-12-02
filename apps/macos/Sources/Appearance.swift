import SwiftUI

struct LinkyColors {
    var dark: Bool
    var page: Color { color(0xfafafa, 0x0a0a0a) }
    var surface: Color { color(0xffffff, 0x111111) }
    var hover: Color { color(0xf2f2f2, 0x202020) }
    var ink: Color { color(0x171717, 0xededed) }
    var muted: Color { color(0x666666, 0xa1a1a1) }
    var border: Color { color(0xe5e5e5, 0x303030) }
    var dots: Color { color(0xdddddd, 0x2e2e2e) }
    var edge: Color { color(0x777777, 0x858585) }
    var danger: Color { color(0xc01c28, 0xff8989) }

    func accent(_ category: Category) -> Color {
        switch category {
        case .relative: return color(0xa63e58, 0xf388a2)
        case .friend: return color(0x285cb6, 0x8ab3ff)
        case .acquaintance: return color(0x226e59, 0x72d6bb)
        }
    }

    private func color(_ light: Int, _ dark: Int) -> Color {
        let value = self.dark ? dark : light
        return Color(red: Double(value >> 16 & 255) / 255,
                     green: Double(value >> 8 & 255) / 255,
                     blue: Double(value & 255) / 255)
    }
}

func geist(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
    .custom("Geist-Regular", fixedSize: size).weight(weight)
}

struct LinkyButton: ButtonStyle {
    var colors: LinkyColors
    var primary = false
    var danger = false
    var height: CGFloat = 36
    @Environment(\.isEnabled) private var enabled
    @State private var hovering = false

    func makeBody(configuration: Configuration) -> some View {
        let fill = danger ? colors.danger : primary ? colors.ink : hovering ? colors.hover : colors.surface
        configuration.label
            .font(geist(14, .medium))
            .foregroundStyle(primary || danger ? colors.surface : colors.ink)
            .padding(.horizontal, 12)
            .frame(minHeight: height)
            .background(fill, in: RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(primary || danger ? fill : colors.border))
            .contentShape(Rectangle())
            .opacity(!enabled ? 0.45 : configuration.isPressed ? 0.78 : 1)
            .onHover { hovering = $0 }
    }
}

struct LinkyCard<Content: View>: View {
    var colors: LinkyColors
    @ViewBuilder var content: Content

    var body: some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(colors.surface, in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(colors.border).allowsHitTesting(false))
    }
}


struct LinkySelect<Value: Hashable>: View {
    let title: String
    let placeholder: String
    let choices: [(value: Value, label: String)]
    @Binding var selection: Value
    let colors: LinkyColors

    var body: some View {
        Menu {
            ForEach(choices.indices, id: \.self) { index in
                let choice = choices[index]
                Button { selection = choice.value } label: {
                    if selection == choice.value {
                        Label(choice.label, systemImage: "checkmark")
                    } else {
                        Text(choice.label)
                    }
                }
            }
        } label: {
            HStack(spacing: 8) {
                Text(choices.first { $0.value == selection }?.label ?? placeholder)
                    .lineLimit(1)
                Spacer(minLength: 0)
                Image(systemName: "chevron.down").font(.system(size: 9, weight: .semibold))
                    .foregroundStyle(colors.muted)
            }
            .font(geist(14))
            .foregroundStyle(colors.ink)
            .padding(.horizontal, 12)
            .frame(minHeight: 40)
            .background(colors.surface, in: RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(colors.border))
        }
        .menuStyle(.borderlessButton)
        .menuIndicator(.hidden)
        .accessibilityLabel(title)
    }
}
