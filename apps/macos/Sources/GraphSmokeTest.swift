import AppKit
import WebKit

@MainActor
enum GraphSmokeTest {
    static func run(in view: WKWebView) async throws {
        NSApp.appearance = NSAppearance(named: .aqua)
        try await check(in: view, """
            await waitFor(() => document.querySelector('.relationship-card-me')?.textContent?.trim(), 'Me node');
            await waitFor(() => document.documentElement.classList.contains('light'), 'light appearance');
            if (performance.getEntriesByType('resource').some(entry => !entry.name.startsWith('linky://app/'))) {
                throw new Error('The graph loaded a resource outside the app bundle.');
            }
            """)
        try await check(in: view, """
            const pane = await waitFor(() => document.querySelector('.react-flow__pane'), 'graph pane');
            const matrix = () => new DOMMatrix(getComputedStyle(document.querySelector('.react-flow__viewport')).transform);
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const beforeZoom = matrix().a;
            document.querySelector('.react-flow__controls-zoomin').click();
            await waitFor(() => matrix().a > beforeZoom, 'zoom button');

            const bounds = pane.getBoundingClientRect();
            const wheel = (options) => pane.dispatchEvent(new WheelEvent('wheel', {
                bubbles: true, cancelable: true, clientX: bounds.x + bounds.width / 2,
                clientY: bounds.y + bounds.height / 2, ...options,
            }));
            const beforePan = matrix();
            wheel({ deltaX: 45, deltaY: 28 });
            await waitFor(() => matrix().a === beforePan.a && matrix().e !== beforePan.e, 'trackpad scroll pans');
            const beforePinch = matrix().a;
            pane.dispatchEvent(new Event('gesturestart', { bubbles: true, cancelable: true }));
            pane.dispatchEvent(Object.assign(new Event('gesturechange', { bubbles: true, cancelable: true }), { scale: 1.15 }));
            await waitFor(() => matrix().a > beforePinch, 'pinch zoom');
            document.querySelector('.react-flow__controls-fitview').click();
            await waitFor(() => {
                const me = document.querySelector('.relationship-card-me').getBoundingClientRect();
                return Math.abs(me.x + me.width / 2 - (bounds.x + bounds.width / 2)) < 2 &&
                    Math.abs(me.y + me.height / 2 - (bounds.y + bounds.height / 2)) < 2;
            }, 'fit view centers Me');
            """)
        NSApp.appearance = NSAppearance(named: .darkAqua)
        try await check(in: view, """
            await waitFor(() => document.documentElement.classList.contains('dark'), 'live dark appearance');
            document.querySelectorAll('.layer-option')[1].click();
            const add = await waitFor(() => document.querySelector('.add-actions button:nth-child(2)'), 'social layer');
            add.click();
            const input = await waitFor(() => document.querySelector('#relationship-form input'), 'relationship editor');
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Smoke Contact');
            input.dispatchEvent(new Event('input', { bubbles: true }));
            const save = await waitFor(() => {
                const button = document.querySelector('button[form="relationship-form"]');
                return button && !button.disabled && button;
            }, 'enabled Save button');
            save.click();
            const card = await waitFor(() => document.querySelector('button.relationship-card[data-category="acquaintance"]'), 'acquaintance card');
            for (const control of [false, true]) {
                const bounds = card.getBoundingClientRect();
                card.dispatchEvent(new MouseEvent('contextmenu', {
                    bubbles: true, cancelable: true, button: control ? 0 : 2, ctrlKey: control,
                    clientX: bounds.x + bounds.width / 2, clientY: bounds.y + bounds.height / 2,
                }));
                const actions = await waitFor(() => {
                    const actions = document.querySelectorAll('.relationship-menu-item');
                    return actions.length === 2 && actions;
                }, 'Edit and Delete menu');
                actions[0].click();
                await waitFor(() => document.querySelector('#relationship-form'), 'Edit action');
                document.querySelector('.dialog-footer button:not(.dialog-delete-action):not([form])').click();
                await waitFor(() => !document.querySelector('#relationship-form'), 'closed editor');
            }
            document.querySelectorAll('.layer-option')[0].click();
            await waitFor(() => !document.querySelector('button.relationship-card') &&
                document.querySelector('.relationship-card-me'), 'separate family layer');
            """)
        try await check(in: view, """
            document.querySelector('.app-header-actions button').click();
            const theme = await waitFor(() => document.querySelector('#theme-preference'), 'theme selector');
            theme.value = 'dark';
            theme.dispatchEvent(new Event('change', { bubbles: true }));
            const language = document.querySelector('#language-preference');
            language.value = 'ru';
            language.dispatchEvent(new Event('change', { bubbles: true }));
            await waitFor(() => document.documentElement.lang === 'ru', 'Russian preference');
            """)
    }

    static func verifyReopened(in view: WKWebView) async throws {
        NSApp.appearance = NSAppearance(named: .aqua)
        try await check(in: view, """
            await waitFor(() => document.documentElement.lang === 'ru' &&
                document.documentElement.classList.contains('dark'), 'restored preferences');
            document.querySelectorAll('.layer-option')[1].click();
            await waitFor(() => Array.from(document.querySelectorAll('.relationship-name'))
                .some(name => name.textContent === 'Smoke Contact'), 'restored acquaintance');
            document.querySelector('.app-header-actions button').click();
            const card = await waitFor(() => document.querySelector('#backup-heading')?.closest('.settings-card'), 'backup settings');
            const load = card.querySelectorAll('.settings-row button')[1];
            const actions = () => card.querySelectorAll('.settings-import-actions button');
            const menu = () => actions().length === 2;
            load.click();
            await waitFor(menu, 'backup confirmation');
            actions()[0].click();
            await waitFor(() => !menu() && document.querySelector('.relationship-name')?.textContent === 'Smoke Contact',
                'canceled import keeps the graph');
            load.click();
            await waitFor(menu, 'backup confirmation after canceling');
            actions()[1].click();
            await waitFor(() => !menu() && document.querySelector('.relationship-name')?.textContent === 'Riley',
                'confirmed import replaces the graph');
            const restored = card.querySelector('.settings-import p[role="status"]')?.textContent;
            card.querySelector('.settings-row button').click();
            await waitFor(() => {
                const status = card.querySelector('.settings-import p[role="status"]')?.textContent;
                return status && status !== restored;
            }, 'finished export');
            """)
    }

    private static func check(in view: WKWebView, _ body: String) async throws {
        _ = try await view.callAsyncJavaScript("""
            async function waitFor(probe, label) {
                for (let attempt = 0; attempt < 75; attempt++) {
                    const value = probe();
                    if (value) return value;
                    await new Promise(resolve => setTimeout(resolve, 40));
                }
                throw new Error('Timed out waiting for ' + label);
            }
            """ + "\n" + body, arguments: [:], in: nil, contentWorld: .page)
    }
}
