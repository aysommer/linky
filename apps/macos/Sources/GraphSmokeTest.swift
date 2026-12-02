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
            const setName = (input, name) => {
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, name);
                input.dispatchEvent(new Event('input', { bubbles: true }));
            };
            const save = async () => {
                const button = await waitFor(() => {
                    const button = document.querySelector('button[form="relationship-form"]');
                    return button && !button.disabled && button;
                }, 'enabled Save button');
                button.click();
            };
            const findCard = (name) => Array.from(document.querySelectorAll('button.relationship-card'))
                .find(button => button.querySelector('.relationship-name')?.textContent === name);
            async function addContact(name) {
                add.click();
                const input = await waitFor(() => document.querySelector('#relationship-form input'), 'relationship editor');
                setName(input, name);
                await save();
                return await waitFor(() => !document.querySelector('#relationship-form') &&
                    findCard(name), 'saved acquaintance and closed editor');
            }
            const card = await addContact('Smoke Contact');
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
            async function openKeyboardMenu(button) {
                if (button.getAttribute('aria-keyshortcuts') !== 'Shift+F10') {
                    throw new Error('The relationship card does not expose a keyboard shortcut.');
                }
                await waitFor(() => {
                    button.focus();
                    return document.activeElement === button;
                }, 'keyboard focus on ' + button.querySelector('.relationship-name')?.textContent);
                button.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'F10', shiftKey: true, bubbles: true, cancelable: true,
                }));
                return await waitFor(() => {
                    const actions = document.querySelectorAll('[role="menuitem"]');
                    return actions.length === 2 && actions;
                }, 'keyboard relationship menu');
            }
            (await openKeyboardMenu(card))[0].click();
            const editInput = await waitFor(() => document.querySelector('#relationship-form input'), 'keyboard edit');
            await waitFor(() => document.activeElement === editInput, 'initial editor focus');
            if (document.hasFocus()) {
                await waitFor(() => {
                    const outline = getComputedStyle(editInput);
                    return outline.outlineStyle === 'solid' && parseFloat(outline.outlineWidth) > 0;
                }, 'editor focus outline');
            }
            setName(editInput, 'Updated Smoke Contact');
            await save();
            const edited = await waitFor(() => findCard('Updated Smoke Contact'), 'edited acquaintance');
            await waitFor(() => document.activeElement === edited, 'focus returns to edited card');

            const temporary = await addContact('Temporary Contact');
            (await openKeyboardMenu(temporary))[1].click();
            const confirmation = await waitFor(() => document.querySelector('[role="alertdialog"]'), 'delete confirmation');
            const cancel = confirmation.querySelector('footer button:first-child');
            await waitFor(() => document.activeElement === cancel, 'safe delete focus');
            cancel.click();
            await waitFor(() => document.activeElement === temporary &&
                !document.querySelector('[role="alertdialog"]'), 'cancel restores card focus');
            (await openKeyboardMenu(temporary))[1].click();
            const removal = await waitFor(() => document.querySelector('[role="alertdialog"]'), 'delete confirmation after cancel');
            removal.querySelector('footer button:last-child').click();
            await waitFor(() => !findCard('Temporary Contact'), 'confirmed delete removes the card');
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
                .some(name => name.textContent === 'Updated Smoke Contact'), 'restored acquaintance');
            document.querySelector('.app-header-actions button').click();
            const card = await waitFor(() => document.querySelector('#backup-heading')?.closest('.settings-card'), 'backup settings');
            const load = card.querySelectorAll('.settings-row button')[1];
            const actions = () => card.querySelectorAll('.settings-import-actions button');
            const menu = () => actions().length === 2;
            load.click();
            await waitFor(menu, 'backup confirmation');
            actions()[0].click();
            await waitFor(() => !menu() && document.querySelector('.relationship-name')?.textContent === 'Updated Smoke Contact',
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

    static func verifyCompactLayout(in view: WKWebView) async throws {
        view.window?.setContentSize(NSSize(width: 400, height: 420))
        view.pageZoom = 1.25
        try await check(in: view, """
            await waitFor(() => innerWidth <= 325 && innerHeight <= 345, 'compact window at 125 percent');
            const page = document.documentElement;
            if (page.scrollWidth > page.clientWidth + 1) throw new Error('The compact graph overflows horizontally.');
            const dialog = await waitFor(() => document.querySelector('[role="dialog"]'), 'compact settings dialog');
            const body = dialog.querySelector('.dialog-body');
            const done = dialog.querySelector('footer button');
            const bounds = done.getBoundingClientRect();
            if (body.scrollHeight <= body.clientHeight || bounds.bottom > innerHeight || bounds.right > innerWidth) {
                throw new Error('The settings body must scroll while Done stays visible.');
            }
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
