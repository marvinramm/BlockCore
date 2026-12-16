/*
 * BlockCore: adapts the lab to a local, single-user Arduino lab. Injected into index.html by build-windows.sh (after the lab's own scripts).
 * - the board (Uno, Nano, Mega) is chosen directly in the robot menu; the start page with all robot systems is never shown
 * - only English (default) and German; the choice is remembered
 * - a local user is created and logged in automatically, so that "my programs" and "save" work without a login dialog
 * - the version is shown next to the logo; at start, a small note appears if a newer version was released on GitHub
 * - "Settings" in the edit menu: colour theme (dark by default), language, block size, grid, sounds, start board, serial monitor,
 *   updates and more; stored in localStorage "blockcore.settings" (blockcore-theme.js applies the theme before the page is drawn)
 */
(function () {
    'use strict';
    var BOARDS = [
        ['uno', 'Arduino Uno'],
        ['nano', 'Arduino Nano'],
        ['mega', 'Arduino Mega 2560']
    ];
    var LANGUAGES = [
        ['de', 'Deutsch'],
        ['en', 'English']
    ];
    var LOCAL_ACCOUNT = 'blockcore';
    var LOCAL_PASSWORD = 'blockcore-local';
    var TEXT = {
        de: { update: 'BlockCore {version} ist verfügbar', download: 'Herunterladen', install: 'Jetzt aktualisieren', downloading: 'Update wird geladen … {percent} %', installing: 'Update wird installiert – BlockCore startet neu …', updateFailed: 'Update fehlgeschlagen', board: 'Board', compiling: 'Programm wird übersetzt …', uploading: 'Wird auf {port} hochgeladen …', done: 'Auf {port} hochgeladen', failed: 'Hochladen fehlgeschlagen', compileFailed: 'Programm hat Fehler' },
        en: { update: 'BlockCore {version} is available', download: 'Download', install: 'Update now', downloading: 'Downloading update … {percent} %', installing: 'Installing update – BlockCore restarts …', updateFailed: 'Update failed', board: 'Board', compiling: 'Compiling program …', uploading: 'Uploading to {port} …', done: 'Uploaded to {port}', failed: 'Upload failed', compileFailed: 'Program has errors' }
    };

    var SETTINGS_KEY = 'blockcore.settings';
    var DEFAULTS = {
        theme: 'dark', // dark, light, system
        blockScale: 1.0,
        grid: false,
        watermark: true,
        sounds: true,
        startBoard: 'last',
        rememberPort: true,
        uploadPanel: true,
        serialBaud: '9600',
        serialTimestamps: false,
        checkUpdates: true,
        updateChannel: 'stable', // stable, beta (pre-releases)
        modulePictures: true
    };
    function loadSettings() {
        var settings = {};
        try {
            settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {};
        } catch (e) {
            settings = {};
        }
        Object.keys(DEFAULTS).forEach(function (key) {
            if (settings[key] === undefined) {
                settings[key] = DEFAULTS[key];
            }
        });
        return settings;
    }

    function saveSettings(settings) {
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        } catch (e) {
            // not stored: the settings are used for this session only
        }
    }

    var settings = loadSettings();

    function store(key, value) {
        try {
            if (value === undefined) {
                return localStorage.getItem('blockcore.' + key);
            }
            localStorage.setItem('blockcore.' + key, value);
        } catch (e) {
            return null;
        }
        return null;
    }

    function modules(names, callback) {
        window.require(names, callback);
    }

    /* waits until the lab has loaded its modules and selected a robot */
    function whenLabReady(callback) {
        var tries = 0;
        (function check() {
            var G = null;
            try {
                if (window.require && window.require.defined && window.require.defined('guiState.controller') && window.require.defined('robot.controller')) {
                    G = window.require('guiState.controller');
                }
            } catch (e) {
                G = null;
            }
            try {
                if (G && typeof G.getRobot === 'function' && G.getRobot()) {
                    callback();
                    return;
                }
            } catch (e) {
                // the lab is still starting
            }
            if (++tries < 600) {
                setTimeout(check, 100);
            }
        })();
    }

    /*
     * without "?loadSystem=..." the lab would show its start page with all robot systems (e.g. after F5, because the lab removes the
     * parameter from the address). Load the board used last instead, before the lab starts.
     */
    if (!/[?&]loadSystem=/.test(location.search)) {
        var startBoard = settings.startBoard && settings.startBoard !== 'last' ? settings.startBoard : store('board');
        location.replace('/?loadSystem=' + encodeURIComponent(startBoard || 'uno'));
        return;
    }

    /* the start page (logo click, "back to robot selection") is not used: the board is chosen in the robot menu */
    document.addEventListener('click', function (event) {
        var target = event.target && event.target.closest && event.target.closest('.menuShowStart, #menuRobotSwitch');
        if (target) {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
        }
    }, true);

    function language(G) {
        return String(G.getLanguage() || 'de').toLowerCase();
    }

    function setupLanguages(G) {
        LANGUAGES.forEach(function (entry) {
            var link = document.querySelector('#language a[lang="' + entry[0] + '"]');
            if (!link) {
                return;
            }
            // the name ("Deutsch", "English") is added by the lab's language style sheet (::after)
            link.parentElement.classList.add('blockcore-language');
            link.addEventListener('click', function () {
                store('language', entry[0]);
                setTimeout(function () {
                    markActive(G);
                }, 500);
            });
        });
        // English on the first start, afterwards the language chosen last
        var wanted = store('language') || 'en';
        if (wanted && wanted !== language(G)) {
            var link = document.querySelector('#language a[lang="' + wanted + '"]');
            if (link) {
                link.click();
            }
        }
    }

    function setupBoards(G, R) {
        var robotConnect = document.getElementById('robotConnect');
        if (!robotConnect || document.getElementById('blockcoreBoards')) {
            return;
        }
        var list = robotConnect.parentElement;
        var heading = document.createElement('li');
        heading.id = 'blockcoreBoards';
        heading.className = 'blockcore-heading';
        heading.textContent = (TEXT[language(G)] || TEXT.en).board;
        var divider = document.createElement('li');
        divider.innerHTML = '<hr class="dropdown-divider">';
        list.appendChild(divider);
        list.appendChild(heading);
        BOARDS.forEach(function (board) {
            var item = document.createElement('li');
            item.className = 'blockcore-board';
            item.setAttribute('data-board', board[0]);
            var link = document.createElement('a');
            link.className = 'dropdown-item';
            link.href = '#';
            link.textContent = board[1];
            link.addEventListener('click', function (event) {
                event.preventDefault();
                if (G.getRobot() !== board[0]) {
                    R.switchRobot(board[0], {}, false, function () {
                        markActive(G);
                    });
                    setTimeout(function () {
                        markActive(G);
                    }, 1500);
                }
            });
            item.appendChild(link);
            list.appendChild(item);
        });
        markActive(G);
    }

    function markActive(G) {
        var robot = G.getRobot();
        if (robot) {
            store('board', robot);
        }
        Array.prototype.forEach.call(document.querySelectorAll('#head-navigation-robot .blockcore-board'), function (item) {
            item.classList.toggle('active', item.getAttribute('data-board') === robot);
        });
        var current = language(G);
        Array.prototype.forEach.call(document.querySelectorAll('#language li.blockcore-language'), function (item) {
            var link = item.querySelector('a');
            item.classList.toggle('active', !!link && link.getAttribute('lang') === current);
        });
        var heading = document.getElementById('blockcoreBoards');
        if (heading) {
            heading.textContent = (TEXT[current] || TEXT.en).board;
        }
    }

    /* one local user for this computer: the lab saves programs only for logged-in users */
    function autoLogin(G, U) {
        if (G.isUserLoggedIn()) {
            return;
        }
        U.login(LOCAL_ACCOUNT, LOCAL_PASSWORD, function (result) {
            if (result.rc === 'ok') {
                G.setLogin(result);
                return;
            }
            U.createUserToServer(LOCAL_ACCOUNT, 'BlockCore', '', LOCAL_PASSWORD, '0', language(G), function (created) {
                if (created.rc === 'ok') {
                    U.login(LOCAL_ACCOUNT, LOCAL_PASSWORD, function (second) {
                        if (second.rc === 'ok') {
                            G.setLogin(second);
                        }
                    });
                }
            });
        });
    }

    /*
     * upload display: a panel at the top with a progress bar (compiling, uploading, done with a check mark) and a spinning ring around
     * the run button. The progress is estimated: compiling fills the bar up to 60 %, uploading up to 95 %.
     */
    function setupUploadDisplay(G) {
        var panel = document.createElement('div');
        panel.id = 'blockcoreUpload';
        panel.innerHTML = '<div class="bc-row"><span class="bc-icon"></span><span class="bc-text"></span></div><div class="bc-bar"><div class="bc-fill"></div></div>';
        document.body.appendChild(panel);
        var fill = panel.querySelector('.bc-fill');
        var textElement = panel.querySelector('.bc-text');
        var progress = 0, target = 0, timer = null, hideTimer = null;

        function text(key, port) {
            return ((TEXT[language(G)] || TEXT.en)[key] || '').replace('{port}', port || '');
        }
        function runButton() {
            return document.getElementById('runOnBrick');
        }
        function ring(on) {
            var button = runButton();
            if (!button) {
                return;
            }
            var existing = button.querySelector('.bc-ring');
            if (on && !existing) {
                var circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                circle.setAttribute('class', 'bc-ring');
                circle.setAttribute('cx', '24');
                circle.setAttribute('cy', '24');
                circle.setAttribute('r', '19');
                button.appendChild(circle);
            } else if (!on && existing) {
                existing.parentNode.removeChild(existing);
            }
        }
        function animate() {
            // move towards the target, slower and slower: the bar never stops completely while waiting
            progress += Math.max((target - progress) * 0.04, 0.05);
            if (progress > target) {
                progress = target;
            }
            fill.style.width = progress + '%';
        }
        function show(state, message, until) {
            clearTimeout(hideTimer);
            panel.className = 'bc-visible bc-' + state;
            textElement.textContent = message;
            target = until;
            if (!timer) {
                timer = setInterval(animate, 50);
            }
            var button = runButton();
            if (button) {
                button.classList.toggle('bc-busy', state === 'busy');
                button.classList.toggle('bc-done', state === 'done');
            }
            ring(state === 'busy');
            if (state !== 'busy') {
                progress = state === 'done' ? 100 : progress;
                fill.style.width = progress + '%';
                clearInterval(timer);
                timer = null;
                hideTimer = setTimeout(function () {
                    panel.className = '';
                    if (button) {
                        button.classList.remove('bc-done');
                    }
                }, state === 'done' ? 2500 : 4000);
            }
        }
        function start() {
            progress = 0;
            fill.style.width = '0%';
            show('busy', text('compiling'), 60);
        }
        function data(options) {
            try {
                return JSON.parse(options.data || '{}');
            } catch (e) {
                return {};
            }
        }
        // the save button is hidden (blockcore.css): move the buttons right of it into its place
        (function closeGap() {
            var save = document.getElementById('saveProgram');
            if (!save) {
                setTimeout(closeGap, 500);
                return;
            }
            var x = /translate\((\d+)/.exec(save.getAttribute('transform') || '');
            Array.prototype.forEach.call(save.parentNode.children, function (button) {
                var match = /translate\((\d+),\s*(\d+)\)/.exec(button.getAttribute('transform') || '');
                if (x && match && +match[1] > +x[1]) {
                    button.setAttribute('transform', 'translate(' + (+match[1] - 50) + ',' + match[2] + ')');
                }
            });
        })();
        $(document).ajaxSend(function (event, xhr, options) {
            if (/\/projectWorkflow\/run$/.test(options.url || '')) {
                start();
            } else if (/\/local\/upload$/.test(options.url || '')) {
                show('busy', text('uploading', data(options).port), 95);
            }
        });
        $(document).ajaxComplete(function (event, xhr, options) {
            var answer = xhr.responseJSON || {};
            if (/\/projectWorkflow\/run$/.test(options.url || '')) {
                if (answer.rc !== 'ok' || !answer.compiledCode) {
                    show('error', text('compileFailed'), progress);
                }
            } else if (/\/local\/upload$/.test(options.url || '')) {
                var port = data(options).port;
                if (xhr.status === 200 && answer.rc === 'ok') {
                    show('done', text('done', port), 100);
                } else {
                    show('error', text('failed'), progress);
                }
            }
        });
    }

    /** "1.0.15" -> [1, 0, 15, ''], "1.1.20-beta" -> [1, 1, 20, 'beta']; null for anything else (e.g. "1.0-dev") */
    function parseVersion(text) {
        var match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.]+))?$/.exec(String(text || '').trim());
        return match ? [+match[1], +match[2], +match[3], match[4] || ''] : null;
    }

    function versionText(v) {
        return v[0] + '.' + v[1] + '.' + v[2] + (v[3] ? '-' + v[3] : '');
    }

    /* the numbers decide; with equal numbers a stable version is newer than a pre-release */
    function isNewer(a, b) {
        for (var i = 0; i < 3; i++) {
            if (a[i] !== b[i]) {
                return a[i] > b[i];
            }
        }
        return !a[3] && !!b[3];
    }

    /* shows the version next to the logo and looks (once per start, silently) for a newer release */
    function setupVersion(G) {
        fetch('/blockcore/version.json', { cache: 'no-store' })
            .then(function (response) {
                return response.json();
            })
            .then(function (info) {
                var version = String(info.version || '');
                var logo = document.getElementById('logoShowStart');
                if (version && logo && !document.getElementById('blockcoreVersion')) {
                    var label = document.createElement('span');
                    label.id = 'blockcoreVersion';
                    label.textContent = 'v' + version;
                    logo.parentNode.insertBefore(label, logo.nextSibling);
                }
                document.title = 'BlockCore ' + version;
                currentVersion = version;
                checkForUpdate(G, version);
            })
            .catch(function () {
                // no version file (development): nothing to show
            });
    }

    var currentVersion = '';

    function checkForUpdate(G, version) {
        var current = parseVersion(version);
        if (!current || !window.fetch || !settings.checkUpdates) {
            return;
        }
        // the server asks GitHub (release feed, no limit of 60 requests per hour like the GitHub API) and keeps the answer for a while
        var channel = settings.updateChannel === 'beta' ? 'beta' : 'stable';
        fetch('/rest/local/update/latest?channel=' + channel, { cache: 'no-store' })
            .then(function (response) {
                return response.ok ? response.json() : null;
            })
            .then(function (answer) {
                var best = answer && answer.ok && parseVersion(answer.version);
                if (!best || !isNewer(best, current)) {
                    return; // up to date, or GitHub not reachable: say nothing
                }
                // once per start of BlockCore (identified by the start time of the server), not after every F5
                var key = answer.started + ' ' + versionText(best);
                try {
                    if (sessionStorage.getItem('blockcore.updateShown') === key) {
                        return;
                    }
                    sessionStorage.setItem('blockcore.updateShown', key);
                } catch (e) {
                    // no session storage: show it
                }
                showUpdate(G, versionText(best), answer.url);
            })
            .catch(function () {
                // server without update check (development): say nothing
            });
    }

    /*
     * note about a newer version. An installed BlockCore installs the update itself ("update now": the server downloads the installer,
     * then BlockCore.exe closes the windows and starts it); an unzipped one links to the download page.
     */
    function showUpdate(G, version, url) {
        var texts = TEXT[language(G)] || TEXT.en;
        var note = document.createElement('div');
        var closeTimer = null;
        var installable = false;
        note.id = 'blockcoreUpdate';
        note.innerHTML = '<span class="bc-update-icon"></span><div class="bc-update-body"><span class="bc-update-text"></span>' +
            '<div class="bc-update-bar"><div class="bc-update-fill"></div></div></div>' +
            '<a class="bc-update-link" target="_blank" rel="noopener"></a><button type="button" class="bc-update-close" aria-label="close">&times;</button>';
        var textElement = note.querySelector('.bc-update-text');
        var fill = note.querySelector('.bc-update-fill');
        var link = note.querySelector('.bc-update-link');
        textElement.textContent = texts.update.replace('{version}', version);
        link.textContent = texts.download;
        link.href = /^https:\/\/github\.com\//.test(url || '') ? url : 'https://github.com/marvinramm/BlockCore/releases/latest';
        function close() {
            note.classList.remove('bc-visible');
            setTimeout(function () {
                if (note.parentNode) {
                    note.parentNode.removeChild(note);
                }
            }, 400);
        }
        function poll() {
            fetch('/rest/local/update', { cache: 'no-store' })
                .then(function (response) {
                    return response.json();
                })
                .then(function (status) {
                    if (status.state === 'DOWNLOADING') {
                        textElement.textContent = texts.downloading.replace('{percent}', status.percent || 0);
                        fill.style.width = (status.percent || 0) + '%';
                        setTimeout(poll, 400);
                    } else if (status.state === 'READY') {
                        note.classList.add('bc-installing');
                        textElement.textContent = texts.installing;
                        fill.style.width = '100%';
                    } else if (status.state === 'FAILED') {
                        failed();
                    } else {
                        setTimeout(poll, 400);
                    }
                })
                .catch(function () {
                    // the server stops for the installation: that is expected after READY
                    if (!note.classList.contains('bc-installing')) {
                        failed();
                    }
                });
        }
        function failed() {
            note.classList.remove('bc-updating');
            note.classList.add('bc-failed');
            textElement.textContent = texts.updateFailed;
            link.textContent = texts.download;
            link.onclick = null;
        }
        note.querySelector('.bc-update-close').addEventListener('click', close);
        document.body.appendChild(note);
        // installed (not unzipped)? then the update is installed directly
        fetch('/rest/local/update', { cache: 'no-store' })
            .then(function (response) {
                return response.json();
            })
            .then(function (status) {
                if (status.canInstall) {
                    installable = true;
                    link.textContent = texts.install;
                    link.removeAttribute('target');
                    link.onclick = function (event) {
                        event.preventDefault();
                        clearTimeout(closeTimer);
                        note.classList.add('bc-updating');
                        textElement.textContent = texts.downloading.replace('{percent}', 0);
                        fetch('/rest/local/update?channel=' + encodeURIComponent(settings.updateChannel || 'stable'), { method: 'POST', cache: 'no-store' })
                            .then(function () {
                                poll();
                            })
                            .catch(failed);
                    };
                }
            })
            .catch(function () {
                // keep the download link
            });
        link.addEventListener('click', function () {
            // the download page opens in the browser: the note is not needed any more (not so for "update now")
            if (!installable) {
                setTimeout(close, 300);
            }
        });
        setTimeout(function () {
            note.classList.add('bc-visible');
        }, 50);
        closeTimer = setTimeout(function () {
            if (!note.classList.contains('bc-updating')) {
                close();
            }
        }, 20000);
    }

    /*
     * the narrow layout (small window) collapses the menus into a button. If that menu was open when the window gets wide again, the
     * navigation bars keep the class "show" and the tab bar covers the dropdown menus (edit, robot, languages): they open but cannot be
     * seen or clicked. Close that state as soon as the wide layout is back; in the narrow layout the version label is hidden.
     */
    function setupResizeFix() {
        function narrow() {
            var toggler = document.getElementById('navbarButtonsHead');
            return !!toggler && getComputedStyle(toggler).display !== 'none';
        }
        function check() {
            var isNarrow = narrow();
            document.documentElement.classList.toggle('blockcore-narrow', isNarrow);
            if (isNarrow) {
                return;
            }
            Array.prototype.forEach.call(document.querySelectorAll('#header .navbar-collapse.show'), function (bar) {
                bar.classList.remove('show');
            });
            var toggler = document.getElementById('navbarButtonsHead');
            if (toggler) {
                toggler.classList.add('collapsed');
                toggler.setAttribute('aria-expanded', 'false');
            }
        }
        var timer = null;
        window.addEventListener('resize', function () {
            clearTimeout(timer);
            timer = setTimeout(check, 150);
        });
        check();
    }

    /*
     * the lab's Blockly loads only NEPO XML (<instance x y><block/></instance>). Blockly's own undo and redo hand it plain <block>
     * elements (redo of a new block, undo of a deleted block), which were silently ignored: wrap them into instances.
     */
    function patchUndoXml() {
        var B = window.Blockly;
        var Xml = B && B.Xml;
        if (!Xml || Xml.domToWorkspace.blockcorePatched) {
            return;
        }
        patchClearForUndo();
        var original = Xml.domToWorkspace;
        var patched = function (xml, workspace) {
            if (xml && xml.childNodes && !(xml instanceof B.Workspace)) {
                Array.prototype.slice.call(xml.childNodes).forEach(function (node) {
                    var name = String(node.nodeName || '').toLowerCase();
                    if (name === 'block' || name === 'shadow') {
                        var instance = document.createElementNS(xml.namespaceURI || null, 'instance');
                        instance.setAttribute('x', node.getAttribute('x') || '0');
                        instance.setAttribute('y', node.getAttribute('y') || '0');
                        xml.replaceChild(instance, node);
                        instance.appendChild(node);
                    }
                });
            }
            // old Blockly versions took (workspace, xml)
            var target = xml instanceof B.Workspace ? xml : workspace;
            var load = target && target.blockcoreLoad;
            if (load) {
                target.blockcoreLoad = null;
            }
            var result = original.apply(this, arguments);
            if (load) {
                forgetLoad(target, load);
            }
            return result;
        };
        patched.blockcorePatched = true;
        Xml.domToWorkspace = patched;
    }

    /*
     * The lab draws a workspace again after many actions: after ▶ (the program comes back from the server), after switching the language,
     * when a program or a configuration is opened. It clears the workspace and loads the XML, and Blockly recorded that as "delete every
     * block, create every block": Ctrl+Z after ▶ made the whole program disappear, the next Ctrl+Z brought it back. Loading is no edit, so
     * its events are taken out of the history again. If the same blocks were drawn again (same ids), the history before stays usable;
     * after another program was loaded it is cleared.
     */
    function blockIds(workspace) {
        return workspace.getAllBlocks().map(function (block) {
            return block.id;
        }).sort().join(' ');
    }

    function patchClearForUndo() {
        var B = window.Blockly;
        if (!B.Workspace || B.Workspace.prototype.clear.blockcorePatched) {
            return;
        }
        var originalClear = B.Workspace.prototype.clear;
        var patchedClear = function () {
            var workspace = this;
            if (workspace.undoStack_ && !workspace.isFlyout && B.Events.recordUndo && B.Events.isEnabled() && !workspace.blockcoreLoad) {
                var load = { undo: workspace.undoStack_.length, redo: workspace.redoStack_.slice(), ids: blockIds(workspace) };
                workspace.blockcoreLoad = load;
                // cleared without loading anything (e.g. a new program): take the events of clearing out, too
                setTimeout(function () {
                    if (workspace.blockcoreLoad === load) {
                        workspace.blockcoreLoad = null;
                        forgetLoad(workspace, load);
                    }
                }, 0);
            }
            return originalClear.apply(this, arguments);
        };
        patchedClear.blockcorePatched = true;
        B.Workspace.prototype.clear = patchedClear;
    }

    function forgetLoad(workspace, load) {
        // Blockly fires its events a moment later (setTimeout 0): wait for them, then cut them off the history
        setTimeout(function () {
            if (blockIds(workspace) === load.ids) {
                workspace.undoStack_.length = Math.min(load.undo, workspace.undoStack_.length);
                workspace.redoStack_.length = 0;
                Array.prototype.push.apply(workspace.redoStack_, load.redo);
            } else {
                workspace.clearUndo();
            }
        }, 0);
    }

    /*
     * undo and redo with the keyboard: Ctrl+Z undoes, Ctrl+Y and Ctrl+Shift+Z redo (Cmd on a Mac), in the workspace that is shown
     * (program or configuration). Blockly itself only knows Ctrl+Z and Ctrl+Shift+Z, and only while the workspace has the focus.
     * Typing in a text field, a block field or the source code editor keeps its own undo.
     */
    function setupUndoRedo() {
        patchUndoXml();
        // the program and the configuration of the start were loaded before: nothing to undo yet
        setTimeout(function () {
            try {
                var G = window.require('guiState.controller');
                [G.getBlocklyWorkspace(), G.getBricklyWorkspace()].forEach(function (workspace) {
                    if (workspace && workspace.clearUndo) {
                        workspace.clearUndo();
                    }
                });
            } catch (e) {
                // the lab is still starting
            }
        }, 0);
        function isTyping(target) {
            if (!target || !target.closest) {
                return false;
            }
            if (target.isContentEditable || target.closest('.ace_editor, .blocklyHtmlInput, .blocklyWidgetDiv')) {
                return true;
            }
            var tag = String(target.tagName || '').toLowerCase();
            return tag === 'textarea' || tag === 'select' || (tag === 'input' && !/^(checkbox|radio|button|submit)$/i.test(target.type || ''));
        }
        function visibleWorkspace() {
            var G = window.require('guiState.controller');
            var configuration = document.getElementById('bricklyDiv');
            if (configuration && configuration.offsetParent !== null && G.getBricklyWorkspace) {
                return G.getBricklyWorkspace();
            }
            return G.getBlocklyWorkspace ? G.getBlocklyWorkspace() : window.Blockly && window.Blockly.getMainWorkspace();
        }
        document.addEventListener('keydown', function (event) {
            if (!(event.ctrlKey || event.metaKey) || event.altKey || isTyping(event.target)) {
                return;
            }
            var key = String(event.key || '').toLowerCase();
            var undo = (key === 'z' || event.keyCode === 90) && !event.shiftKey;
            var redo = ((key === 'y' || event.keyCode === 89) && !event.shiftKey) || ((key === 'z' || event.keyCode === 90) && event.shiftKey);
            if (!undo && !redo) {
                return;
            }
            if (document.querySelector('.modal.show')) {
                return; // a dialog is open
            }
            var workspace;
            try {
                workspace = visibleWorkspace();
            } catch (e) {
                return;
            }
            if (!workspace || typeof workspace.undo !== 'function') {
                return;
            }
            if (window.Blockly && window.Blockly.dragMode_ && window.Blockly.dragMode_ !== 0) {
                return; // a block is being dragged
            }
            event.preventDefault();
            event.stopImmediatePropagation(); // Blockly would undo a second time
            if (window.Blockly && window.Blockly.hideChaff) {
                window.Blockly.hideChaff();
            }
            workspace.undo(redo);
        }, true);
    }

    /* ------------------------------------------------------------------ pictures of the modules */

    /*
     * every configuration block of a module gets a flat picture of the part below its title (modules/<name>.svg). The picture is an
     * unnamed image field: it is not stored in the program and does not change the pins of the block.
     */
    var MODULE_PICTURES = ['ultrasonic', 'tcs34725', 'mpu6050', 'analogjoystick', 'ds18b20', 'led', 'rgbled', 'buzzer', 'relay', 'servo',
        'stepmotor', 'lcd', 'lcdi2c', 'oledssd1306i2c', 'l293dmotor', 'key', 'light', 'potentiometer', 'temperature', 'humidity', 'infrared',
        'motion', 'rfid', 'moisture', 'pulse', 'drop', 'digitalout', 'digitalin', 'analogout', 'analogin'];

    function patchModuleBlocks() {
        var B = window.Blockly;
        if (!B || !B.Blocks || !B.Blocks.robConf_led || !B.FieldImage) {
            return false;
        }
        MODULE_PICTURES.forEach(function (name) {
            var definition = B.Blocks['robConf_' + name];
            if (!definition || definition.blockcorePicture) {
                return;
            }
            var init = definition.init;
            definition.init = function () {
                init.apply(this, arguments);
                if (!settings.modulePictures) {
                    return;
                }
                var input = this.appendDummyInput('BLOCKCORE_PICTURE');
                // the lab reads the second field of every row (name check of the configuration): an empty label first
                input.appendField(new B.FieldLabel(''));
                input.appendField(new B.FieldImage('/blockcore/modules/' + name + '.svg', 96, 51, ''));
                if (B.ALIGN_CENTRE !== undefined) {
                    input.setAlign(B.ALIGN_CENTRE);
                }
                // second row, right below the title
                this.inputList.splice(this.inputList.indexOf(input), 1);
                this.inputList.splice(1, 0, input);
            };
            definition.blockcorePicture = true;
        });
        return true;
    }

    /* draws the configuration again (e.g. after the pictures were switched on or off) */
    function redrawConfiguration() {
        try {
            var ws = window.require('guiState.controller').getBricklyWorkspace();
            if (!ws || !ws.getAllBlocks().length) {
                return;
            }
            var xml = window.Blockly.Xml.workspaceToDom(ws);
            window.Blockly.Events.disable();
            try {
                ws.clear();
                window.Blockly.Xml.domToWorkspace(xml, ws);
            } finally {
                window.Blockly.Events.enable();
            }
        } catch (e) {
            // the lab is still starting
        }
    }

    (function waitForBlockly() {
        if (!patchModuleBlocks()) {
            setTimeout(waitForBlockly, 15);
            return;
        }
        // as early as possible: loading a program must not end up in the undo history (see patchClearForUndo)
        patchUndoXml();
    })();

    /* ------------------------------------------------------------------ clean up (edit menu) */

    var EXTRA_TEXT = {
        de: {
            cleanUp: 'Aufräumen', examples: 'Beispiele', examplesTitle: 'Beispiele: Sensoren testen',
            examplesIntro: 'Jedes Beispiel liest einen Sensor aus und zeigt seine Werte zweimal pro Sekunde im seriellen Monitor: ' +
                'Beispiel öffnen, ▶ drücken, dann Roboter → Serieller Monitor. Die Pins passen zum Uno und Nano, auch mit dem Motor-Shield.',
            open: 'Öffnen', replace: 'Ersetzen?', replaceHint: 'Dein Programm ist nicht gespeichert. Noch einmal klicken, um es zu ersetzen.',
            close: 'Schließen', loaded: 'Beispiel geladen: ▶ drücken, dann Roboter → Serieller Monitor', loadFailed: 'Die Beispiele konnten nicht geladen werden.'
        },
        en: {
            cleanUp: 'Clean up', examples: 'Examples', examplesTitle: 'Examples: test the sensors',
            examplesIntro: 'Every example reads one sensor and shows its values twice per second in the serial monitor: ' +
                'open the example, press ▶, then robot → Serial Monitor. The pins fit the Uno and Nano, also with the motor shield.',
            open: 'Open', replace: 'Replace?', replaceHint: 'Your program is not saved. Click again to replace it.',
            close: 'Close', loaded: 'Example loaded: press ▶, then robot → Serial Monitor', loadFailed: 'The examples could not be loaded.'
        }
    };

    function extraText(G) {
        return EXTRA_TEXT[language(G)] || EXTRA_TEXT.en;
    }

    function isProgramView() {
        var configuration = document.getElementById('bricklyDiv');
        return !(configuration && configuration.offsetParent !== null);
    }

    /*
     * arranges the blocks: in the program the start block top left, below it the own procedures, then loose blocks; in the robot
     * configuration the board first and the parts in columns next to it. One Ctrl+Z undoes it.
     */
    function cleanUp(G) {
        var B = window.Blockly;
        var program = isProgramView();
        var ws = program ? G.getBlocklyWorkspace() : G.getBricklyWorkspace();
        if (!ws || !B) {
            return;
        }
        var tops = ws.getTopBlocks(true);
        if (!tops.length) {
            return;
        }
        var GAP = 40;
        function size(block) {
            // the drawn size counts: the board of the configuration is a picture that Blockly does not know as part of the block (20 x 28)
            var hw = block.getHeightWidth();
            var box = { width: 0, height: 0 };
            try {
                box = block.getSvgRoot().getBBox();
            } catch (e) {
                // not drawn
            }
            return { width: Math.max(hw.width, box.width), height: Math.max(hw.height, box.height) };
        }
        function place(block, x, y) {
            var xy = block.getRelativeToSurfaceXY();
            block.moveBy(x - xy.x, y - xy.y);
        }
        function column(blocks, x, y, maxHeight) {
            // stacks the blocks; a new column starts when maxHeight is reached
            var top = y;
            var width = 0;
            blocks.forEach(function (block) {
                var s = size(block);
                if (maxHeight && y > top && y + s.height > top + maxHeight) {
                    x += width + GAP;
                    y = top;
                    width = 0;
                }
                place(block, x, y);
                y += s.height + GAP;
                width = Math.max(width, s.width);
            });
            return { right: x + width, bottom: y };
        }
        B.Events.setGroup(true);
        try {
            if (program) {
                var start = tops.filter(function (block) {
                    return /^robControls_start/.test(block.type);
                })[0] || tops[0];
                var procedures = tops.filter(function (block) {
                    return block !== start && /Procedures_def/.test(block.type);
                });
                var loose = tops.filter(function (block) {
                    return block !== start && procedures.indexOf(block) < 0;
                });
                // one column (also in a narrow window everything is reached by scrolling down): main program, procedures, loose blocks
                place(start, GAP, GAP);
                var next = column(procedures, GAP, GAP + size(start).height + 2 * GAP, 0).bottom;
                column(loose, GAP, next + (procedures.length ? GAP : 0), 0);
            } else {
                var board = tops.filter(function (block) {
                    return block.type === 'robConf_robot';
                })[0];
                var parts = tops.filter(function (block) {
                    return block !== board;
                });
                var x = GAP;
                var height = 0;
                if (board) {
                    place(board, GAP, GAP);
                    x = GAP + size(board).width + 2 * GAP;
                    height = size(board).height;
                }
                column(parts, x, GAP, Math.max(height, 420));
            }
        } finally {
            B.Events.setGroup(false);
        }
        // show the top left corner: the first block a little away from the edge. Blockly updates the size of the content a moment later.
        setTimeout(function () {
            try {
                if (ws.resizeContents) {
                    ws.resizeContents();
                }
                // like Blockly itself when the workspace is dragged (scrollbar.set() counts in pixels of the scrollbar)
                var metrics = ws.getMetrics();
                var margin = GAP * ws.scale - GAP / 2;
                ws.scrollX = -margin;
                ws.scrollY = -margin;
                ws.translate(ws.scrollX + metrics.absoluteLeft, ws.scrollY + metrics.absoluteTop);
                if (ws.scrollbar) {
                    ws.scrollbar.resize();
                }
            } catch (e) {
                // scrolling is a nicety
            }
        }, 50);
    }

    /* adds an entry (once) to the edit menus of the program and of the robot configuration; its text is set by updateMenuTexts */
    function addEditMenuItem(className, icon, onClick, divider) {
        ['#head-navigation-program-edit', '#head-navigation-configuration-edit'].forEach(function (selector) {
            var menu = document.querySelector(selector + ' .dropdown-menu');
            if (!menu || menu.querySelector('.' + className)) {
                return;
            }
            if (divider) {
                var line = document.createElement('li');
                line.innerHTML = '<hr class="dropdown-divider">';
                menu.appendChild(line);
            }
            var item = document.createElement('li');
            item.className = className;
            item.innerHTML = '<a class="dropdown-item" href="#"><span class="typcn ' + icon + '"></span><span class="bc-menu-label"></span></a>';
            item.querySelector('a').addEventListener('click', function (event) {
                event.preventDefault();
                onClick();
            });
            menu.appendChild(item);
        });
    }

    /* the texts of BlockCore's menu entries follow the language of the lab (written only when they change) */
    function updateMenuTexts(G) {
        var texts = {
            '.blockcore-cleanup-item .bc-menu-label': extraText(G).cleanUp,
            '.blockcore-settings-item .bc-menu-label': settingsText(G).menu,
            '.bc-examples-label': extraText(G).examples
        };
        Object.keys(texts).forEach(function (selector) {
            Array.prototype.forEach.call(document.querySelectorAll(selector), function (label) {
                if (label.textContent !== ' ' + texts[selector]) {
                    label.textContent = ' ' + texts[selector];
                }
            });
        });
    }

    /* ------------------------------------------------------------------ examples */

    var examples = null;

    function loadExampleList(callback) {
        if (examples) {
            callback(examples);
            return;
        }
        fetch('/blockcore/examples/index.json', { cache: 'no-store' })
            .then(function (response) {
                return response.ok ? response.json() : null;
            })
            .then(function (list) {
                examples = Array.isArray(list) ? list : null;
                callback(examples);
            })
            .catch(function () {
                callback(null);
            });
    }

    function addExamplesMenu(G) {
        var robotMenu = document.getElementById('head-navigation-robot');
        if (!robotMenu || document.getElementById('head-navigation-examples')) {
            return;
        }
        var item = document.createElement('li');
        item.className = 'nav-item notStart';
        item.id = 'head-navigation-examples';
        item.innerHTML = '<a class="nav-link" href="#" id="menuBlockcoreExamples"><span class="head-navi-icons typcn typcn-document-text"></span>' +
            '<span class="bc-examples-label"></span></a>';
        item.querySelector('a').addEventListener('click', function (event) {
            event.preventDefault();
            openExamples(G);
        });
        robotMenu.parentNode.insertBefore(item, robotMenu.nextSibling);
    }

    /* ------------------------------------------------------------------ dialogs */

    /*
     * opens a dialog (settings, examples): a dimmed background, the dialog fades in. It closes with ×, Escape, a click beside it and
     * every element with data-close. html is the dialog itself (<div class="bc-dialog">…).
     */
    function openDialog(id, html) {
        var old = document.getElementById(id);
        if (old) {
            old.parentNode.removeChild(old);
        }
        var overlay = document.createElement('div');
        overlay.id = id;
        overlay.className = 'bc-overlay';
        overlay.innerHTML = html;
        document.body.appendChild(overlay);
        function onKey(event) {
            if (event.key === 'Escape') {
                event.stopPropagation();
                close();
            }
        }
        function close() {
            document.removeEventListener('keydown', onKey, true);
            overlay.classList.remove('bc-open');
            setTimeout(function () {
                if (overlay.parentNode) {
                    overlay.parentNode.removeChild(overlay);
                }
            }, 200);
        }
        document.addEventListener('keydown', onKey, true);
        overlay.addEventListener('click', function (event) {
            if (event.target === overlay || event.target.closest('[data-close]')) {
                close();
            }
        });
        setTimeout(function () {
            overlay.classList.add('bc-open');
        }, 10);
        return { overlay: overlay, close: close };
    }

    function dialogHead(id, title, closeLabel) {
        return '<div class="bc-dialog-head"><h2 id="' + id + '">' + title + '</h2>' +
            '<button type="button" class="bc-x" data-close aria-label="' + closeLabel + '">&times;</button></div>';
    }

    function openExamples(G) {
        var t = extraText(G);
        var lang = language(G) === 'de' ? 'de' : 'en';
        var dialog = openDialog('bcExamples',
            '<div class="bc-dialog bc-wide" role="dialog" aria-modal="true" aria-labelledby="bcExamplesTitle">' +
            dialogHead('bcExamplesTitle', t.examplesTitle, t.close) +
            '<div class="bc-dialog-body"><p class="bc-intro"></p><ul class="bc-examples"></ul></div></div>');
        var close = dialog.close;
        dialog.overlay.querySelector('.bc-intro').textContent = t.examplesIntro;
        var list = dialog.overlay.querySelector('.bc-examples');
        loadExampleList(function (entries) {
            if (!entries) {
                list.innerHTML = '<li class="bc-muted"></li>';
                list.firstChild.textContent = t.loadFailed;
                return;
            }
            entries.forEach(function (example) {
                var li = document.createElement('li');
                li.innerHTML = '<div><strong></strong><span class="bc-muted"></span></div><button type="button" class="bc-btn bc-primary"></button>';
                li.querySelector('strong').textContent = example.title[lang] || example.title.en;
                li.querySelector('.bc-muted').textContent = example.wiring[lang] || example.wiring.en;
                var button = li.querySelector('button');
                button.textContent = t.open;
                button.addEventListener('click', function () {
                    var unsaved = false;
                    try {
                        unsaved = typeof G.isProgramSaved === 'function' && !G.isProgramSaved() && G.getBlocklyWorkspace().getAllBlocks().length > 2;
                    } catch (e) {
                        unsaved = false;
                    }
                    if (unsaved && !button.classList.contains('bc-confirm')) {
                        button.classList.add('bc-confirm');
                        button.textContent = t.replace;
                        button.title = t.replaceHint;
                        return;
                    }
                    openExample(G, example, lang, close);
                });
                list.appendChild(li);
            });
        });
    }

    function openExample(G, example, lang, close) {
        var t = extraText(G);
        fetch('/blockcore/examples/' + encodeURIComponent(example.file[lang] || example.file.en), { cache: 'no-store' })
            .then(function (response) {
                if (!response.ok) {
                    throw new Error(String(response.status));
                }
                return response.text();
            })
            .then(function (xml) {
                modules(['import.controller', 'message'], function (IMPORT, MSG) {
                    var name = 'Test_' + example.id;
                    IMPORT.loadProgramFromXML(name, xml);
                    close();
                    // the lab names an imported program "NEPOprog": give it the name of the example as soon as it is shown
                    var tries = 0;
                    (function rename() {
                        var ws = G.getBlocklyWorkspace();
                        if (ws && ws.getBlockById(example.id + '-1')) {
                            if (typeof G.setProgramName === 'function') {
                                G.setProgramName(name);
                            }
                            MSG.displayMessage(t.loaded, 'TOAST', '');
                        } else if (++tries < 50) {
                            setTimeout(rename, 100);
                        }
                    })();
                });
            })
            .catch(function () {
                modules(['message'], function (MSG) {
                    MSG.displayMessage(t.loadFailed, 'POPUP', '');
                });
            });
    }

    /* ------------------------------------------------------------------ settings */

    var SETTINGS_TEXT = {
        de: {
            menu: 'Einstellungen', title: 'Einstellungen', close: 'Schließen', reset: 'Zurücksetzen',
            appearance: 'Darstellung', theme: 'Farbschema', dark: 'Dunkel', light: 'Hell', system: 'Wie Windows',
            language: 'Sprache', workspace: 'Programmierfläche', blockScale: 'Blockgröße', grid: 'Raster anzeigen',
            watermark: 'Logo im Hintergrund', sounds: 'Klicktöne der Blöcke', modulePictures: 'Bilder der Bauteile in der Roboterkonfiguration', start: 'Start', startBoard: 'Board beim Start',
            last: 'Zuletzt benutztes', upload: 'Hochladen', rememberPort: 'Letzten COM-Port wieder wählen',
            uploadPanel: 'Fortschritt beim Hochladen anzeigen', serial: 'Serieller Monitor', serialBaud: 'Baudrate',
            serialTimestamps: 'Zeitstempel', updates: 'Updates', checkUpdates: 'Beim Start nach neuer Version suchen',
            updateChannel: 'Update-Kanal', stable: 'Stabil', beta: 'Beta (Vorabversionen)',
            about: 'Über BlockCore', aboutText: 'Blockprogrammierung für Arduino und ESP32, basierend auf dem Open Roberta Lab.',
            licenses: 'Lizenzen', shortcuts: 'Tastenkürzel', shortcutsText: 'Strg+Z rückgängig · Strg+Y wiederholen · Strg+, Einstellungen'
        },
        en: {
            menu: 'Settings', title: 'Settings', close: 'Close', reset: 'Reset',
            appearance: 'Appearance', theme: 'Theme', dark: 'Dark', light: 'Light', system: 'Like Windows',
            language: 'Language', workspace: 'Workspace', blockScale: 'Block size', grid: 'Show grid',
            watermark: 'Logo in the background', sounds: 'Block click sounds', modulePictures: 'Pictures of the parts in the robot configuration', start: 'Start', startBoard: 'Board at start',
            last: 'Last used', upload: 'Upload', rememberPort: 'Select the last COM port again',
            uploadPanel: 'Show the upload progress', serial: 'Serial monitor', serialBaud: 'Baud rate',
            serialTimestamps: 'Timestamps', updates: 'Updates', checkUpdates: 'Look for a new version at start',
            updateChannel: 'Update channel', stable: 'Stable', beta: 'Beta (pre-releases)',
            about: 'About BlockCore', aboutText: 'Block programming for Arduino and ESP32, based on the Open Roberta Lab.',
            licenses: 'Licenses', shortcuts: 'Keyboard shortcuts', shortcutsText: 'Ctrl+Z undo · Ctrl+Y redo · Ctrl+, settings'
        }
    };

    function resolvedTheme() {
        if (settings.theme === 'system') {
            return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
        }
        return settings.theme === 'light' ? 'light' : 'dark';
    }

    var originalPlayAudio = null;

    function applySettings(changed) {
        var root = document.documentElement;
        root.setAttribute('data-bc-theme', resolvedTheme());
        root.classList.toggle('bc-grid', !!settings.grid);
        root.classList.toggle('bc-no-watermark', !settings.watermark);
        root.classList.toggle('bc-no-upload-panel', !settings.uploadPanel);
        if (!changed || changed === 'blockScale') {
            applyBlockScale(true);
        }
        if (changed === 'modulePictures') {
            redrawConfiguration();
        }
        var Blockly = window.Blockly;
        if (Blockly && Blockly.WorkspaceSvg && Blockly.WorkspaceSvg.prototype.playAudio) {
            if (!originalPlayAudio) {
                originalPlayAudio = Blockly.WorkspaceSvg.prototype.playAudio;
            }
            Blockly.WorkspaceSvg.prototype.playAudio = settings.sounds ? originalPlayAudio : function () {};
        }
        if (!settings.rememberPort) {
            try {
                localStorage.removeItem('openroberta.localSerial.lastUploadPort');
            } catch (e) {
                // ignore
            }
        }
        // the serial monitor window reads these
        try {
            localStorage.setItem('serial.baud', String(settings.serialBaud));
            localStorage.setItem('serial.timestamps', settings.serialTimestamps ? '1' : '0');
        } catch (e) {
            // ignore
        }
    }

    /* block size of the program workspace (the configuration keeps the zoom of the lab, which fits the board) */
    var scaledWorkspace = null;
    function applyBlockScale(force) {
        var ws = null;
        try {
            ws = window.require('guiState.controller').getBlocklyWorkspace();
        } catch (e) {
            return;
        }
        if (ws && ws.setScale && (force || ws !== scaledWorkspace)) {
            scaledWorkspace = ws;
            ws.setScale(Number(settings.blockScale) || 1);
        }
    }

    function settingsText(G) {
        return SETTINGS_TEXT[language(G)] || SETTINGS_TEXT.en;
    }

    function openSettings(G) {
        var t = settingsText(G);
        var boards = BOARDS.map(function (b) {
            return '<option value="' + b[0] + '">' + b[1] + '</option>';
        }).join('');
        var bauds = [300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 74880, 115200, 230400, 250000, 500000, 1000000].map(function (b) {
            return '<option value="' + b + '">' + b + '</option>';
        }).join('');
        var overlay = openDialog('bcSettings',
            '<div class="bc-dialog" role="dialog" aria-modal="true" aria-labelledby="bcSettingsTitle">' +
            dialogHead('bcSettingsTitle', t.title, t.close) +
            '<div class="bc-dialog-body">' +
            '<section><h3>' + t.appearance + '</h3>' +
            '<div class="bc-row"><span>' + t.theme + '</span><div class="bc-seg" data-setting="theme">' +
            '<button type="button" data-value="dark">' + t.dark + '</button><button type="button" data-value="light">' + t.light + '</button>' +
            '<button type="button" data-value="system">' + t.system + '</button></div></div>' +
            '<div class="bc-row"><span>' + t.language + '</span><div class="bc-seg" data-setting="language">' +
            '<button type="button" data-value="en">English</button><button type="button" data-value="de">Deutsch</button></div></div>' +
            '</section>' +
            '<section><h3>' + t.workspace + '</h3>' +
            '<div class="bc-row"><span>' + t.blockScale + '</span><div class="bc-range"><input type="range" min="0.6" max="1.6" step="0.1" data-setting="blockScale"><output></output></div></div>' +
            '<label class="bc-row bc-switch"><span>' + t.grid + '</span><input type="checkbox" data-setting="grid"><i></i></label>' +
            '<label class="bc-row bc-switch"><span>' + t.watermark + '</span><input type="checkbox" data-setting="watermark"><i></i></label>' +
            '<label class="bc-row bc-switch"><span>' + t.sounds + '</span><input type="checkbox" data-setting="sounds"><i></i></label>' +
            '<label class="bc-row bc-switch"><span>' + t.modulePictures + '</span><input type="checkbox" data-setting="modulePictures"><i></i></label>' +
            '</section>' +
            '<section><h3>' + t.start + ' &amp; ' + t.upload + '</h3>' +
            '<div class="bc-row"><span>' + t.startBoard + '</span><select data-setting="startBoard"><option value="last">' + t.last + '</option>' + boards + '</select></div>' +
            '<label class="bc-row bc-switch"><span>' + t.rememberPort + '</span><input type="checkbox" data-setting="rememberPort"><i></i></label>' +
            '<label class="bc-row bc-switch"><span>' + t.uploadPanel + '</span><input type="checkbox" data-setting="uploadPanel"><i></i></label>' +
            '</section>' +
            '<section><h3>' + t.serial + '</h3>' +
            '<div class="bc-row"><span>' + t.serialBaud + '</span><select data-setting="serialBaud">' + bauds + '</select></div>' +
            '<label class="bc-row bc-switch"><span>' + t.serialTimestamps + '</span><input type="checkbox" data-setting="serialTimestamps"><i></i></label>' +
            '</section>' +
            '<section><h3>' + t.updates + '</h3>' +
            '<label class="bc-row bc-switch"><span>' + t.checkUpdates + '</span><input type="checkbox" data-setting="checkUpdates"><i></i></label>' +
            '<div class="bc-row"><span>' + t.updateChannel + '</span><div class="bc-seg" data-setting="updateChannel">' +
            '<button type="button" data-value="stable">' + t.stable + '</button><button type="button" data-value="beta">' + t.beta + '</button></div></div>' +
            '</section>' +
            '<section class="bc-about"><h3>' + t.about + '</h3><p>' + t.aboutText + '</p>' +
            '<p class="bc-muted"><span class="bc-version"></span> · <a href="https://github.com/marvinramm/BlockCore" target="_blank" rel="noopener">GitHub</a> · ' +
            '<a href="/blockcore/THIRD-PARTY-NOTICES.txt" target="_blank" rel="noopener">' + t.licenses + '</a></p>' +
            '<p class="bc-muted">' + t.shortcuts + ': ' + t.shortcutsText + '</p></section>' +
            '</div>' +
            '<div class="bc-dialog-foot"><button type="button" class="bc-btn" data-reset>' + t.reset + '</button><button type="button" class="bc-btn bc-primary" data-close>' + t.close + '</button></div>' +
            '</div>').overlay;
        var version = document.getElementById('blockcoreVersion');
        overlay.querySelector('.bc-version').textContent = 'BlockCore ' + (version ? version.textContent.replace(/^v/, '') : '');

        function sync() {
            Array.prototype.forEach.call(overlay.querySelectorAll('[data-setting]'), function (control) {
                var key = control.getAttribute('data-setting');
                var value = key === 'language' ? language(G) : settings[key];
                if (control.classList.contains('bc-seg')) {
                    Array.prototype.forEach.call(control.querySelectorAll('button'), function (button) {
                        button.classList.toggle('active', button.getAttribute('data-value') === String(value));
                    });
                } else if (control.type === 'checkbox') {
                    control.checked = !!value;
                } else {
                    control.value = String(value);
                    if (control.type === 'range') {
                        control.parentNode.querySelector('output').textContent = Math.round(Number(value) * 100) + ' %';
                    }
                }
            });
        }
        function set(key, value) {
            if (key === 'language') {
                var link = document.querySelector('#language a[lang="' + value + '"]');
                if (link) {
                    link.click();
                }
                setTimeout(function () {
                    updateMenuTexts(G);
                    openSettings(G); // texts in the new language
                }, 600);
                return;
            }
            settings[key] = value;
            saveSettings(settings);
            applySettings(key);
            sync();
            if ((key === 'updateChannel' || key === 'checkUpdates') && value !== false && currentVersion) {
                try {
                    sessionStorage.removeItem('blockcore.updateShown');
                } catch (e) {
                    // ignore
                }
                var note = document.getElementById('blockcoreUpdate');
                if (note && note.parentNode) {
                    note.parentNode.removeChild(note);
                }
                checkForUpdate(G, currentVersion);
            }
        }
        Array.prototype.forEach.call(overlay.querySelectorAll('.bc-seg'), function (group) {
            group.addEventListener('click', function (event) {
                var button = event.target.closest('button');
                if (button) {
                    set(group.getAttribute('data-setting'), button.getAttribute('data-value'));
                }
            });
        });
        Array.prototype.forEach.call(overlay.querySelectorAll('input[data-setting], select[data-setting]'), function (control) {
            control.addEventListener(control.type === 'range' ? 'input' : 'change', function () {
                var key = control.getAttribute('data-setting');
                set(key, control.type === 'checkbox' ? control.checked : control.type === 'range' ? Number(control.value) : control.value);
            });
        });
        overlay.addEventListener('click', function (event) {
            if (event.target.closest('[data-reset]')) {
                settings = loadSettingsFrom({});
                saveSettings(settings);
                applySettings();
                sync();
            }
        });
        sync();
    }

    function loadSettingsFrom(values) {
        var result = {};
        Object.keys(DEFAULTS).forEach(function (key) {
            result[key] = values[key] === undefined ? DEFAULTS[key] : values[key];
        });
        return result;
    }

    function setupSettings(G) {
        addEditMenuItem('blockcore-cleanup-item', 'typcn-flow-children', function () {
            cleanUp(G);
        }, false);
        addEditMenuItem('blockcore-settings-item', 'typcn-cog-outline', function () {
            openSettings(G);
        }, true);
        addExamplesMenu(G);
        updateMenuTexts(G);
        applySettings();
        if (window.matchMedia) {
            window.matchMedia('(prefers-color-scheme: light)').addListener(function () {
                if (settings.theme === 'system') {
                    applySettings('theme');
                }
            });
        }
        // Ctrl+, opens the settings
        document.addEventListener('keydown', function (event) {
            if ((event.ctrlKey || event.metaKey) && event.key === ',') {
                event.preventDefault();
                openSettings(G);
            }
        });
    }

    whenLabReady(function () {
        modules(['guiState.controller', 'robot.controller', 'user.model'], function (G, R, U) {
            setupLanguages(G);
            setupBoards(G, R);
            setupUploadDisplay(G);
            setupVersion(G);
            setupSettings(G);
            setTimeout(function () {
                try {
                    var ws = G.getBricklyWorkspace();
                    var drawnWithout = ws && ws.getAllBlocks().some(function (block) {
                        return MODULE_PICTURES.indexOf(String(block.type).replace('robConf_', '')) >= 0 && !block.getInput('BLOCKCORE_PICTURE');
                    });
                    if (drawnWithout && settings.modulePictures) {
                        redrawConfiguration();
                    }
                } catch (e) {
                    // ignore
                }
            }, 500);
            setupResizeFix();
            setupUndoRedo();
            setupFirstSave();
            autoLogin(G, U);
            try {
                setupProgramTabs(G);
            } catch (e) {
                window.console && console.error('BlockCore: program tabs', e);
            }
            setupTick(G);
        });
    });

    /* ------------------------------------------------------------------ program tabs */

    var TABS_KEY = 'blockcore.tabs';
    var TABS_TEXT = {
        de: { add: 'Neues Programm in einem neuen Tab', close: 'Tab schließen', unsaved: 'nicht gespeichert',
            confirmClose: 'Nicht gespeichert: noch einmal klicken, um den Tab zu schließen' },
        en: { add: 'New program in a new tab', close: 'Close tab', unsaved: 'not saved',
            confirmClose: 'Not saved: click again to close the tab' }
    };

    /*
     * Several programs open at the same time, each in its own tab next to "program" and "robot configuration". A tab keeps its program,
     * its robot configuration, the board, the name, whether it is saved, and (while BlockCore runs) its undo history. Only the tab that
     * is shown lives in the lab; switching takes a snapshot of it and loads the other one. Everything the lab does (open, new, save,
     * import, examples) happens in the tab that is shown. The tabs are kept in localStorage, so they are there again after a restart,
     * with unsaved programs.
     */
    var programTabs = { list: [], active: 0, busy: false, nextId: 1, ticks: 0 };

    function tabsText(G) {
        return TABS_TEXT[language(G)] || TABS_TEXT.en;
    }

    function newTabId() {
        return 't' + Date.now().toString(36) + (programTabs.nextId++);
    }

    /* the state of the lab as a tab; with the undo history, if withUndo */
    function snapshotTab(G, tab, withUndo) {
        var B = window.Blockly;
        var ws = G.getBlocklyWorkspace();
        var bws = G.getBricklyWorkspace();
        if (!ws) {
            return tab;
        }
        tab.robot = G.getRobot();
        tab.name = G.getProgramName();
        tab.timestamp = G.getProgramTimestamp() || '';
        tab.progXml = B.Xml.domToText(B.Xml.workspaceToDom(ws));
        tab.confXml = bws ? B.Xml.domToText(B.Xml.workspaceToDom(bws)) : G.getConfigurationXML();
        tab.confName = G.getConfigurationName() || '';
        tab.programSaved = !!G.isProgramSaved();
        tab.confSaved = !!G.isConfigurationSaved();
        if (withUndo && ws.undoStack_) {
            tab.undo = ws.undoStack_.slice();
            tab.redo = ws.redoStack_.slice();
        }
        return tab;
    }

    function storeTabs() {
        try {
            var list = programTabs.list.map(function (tab) {
                return {
                    id: tab.id, robot: tab.robot, name: tab.name, timestamp: tab.timestamp, progXml: tab.progXml, confXml: tab.confXml,
                    confName: tab.confName, programSaved: tab.programSaved, confSaved: tab.confSaved
                };
            });
            localStorage.setItem(TABS_KEY, JSON.stringify({ active: programTabs.active, list: list }));
        } catch (e) {
            // storage full or not available: the tabs live on until BlockCore is closed
        }
    }

    function loadStoredTabs() {
        try {
            var stored = JSON.parse(localStorage.getItem(TABS_KEY) || 'null');
            if (stored && Array.isArray(stored.list) && stored.list.length) {
                var list = stored.list.filter(function (tab) {
                    return tab && typeof tab.progXml === 'string' && typeof tab.confXml === 'string' && tab.progXml && tab.confXml;
                });
                if (list.length) {
                    var active = Math.min(Math.max(0, stored.active | 0), list.length - 1);
                    return { list: list, active: active };
                }
            }
        } catch (e) {
            // broken data: start with one tab
        }
        return null;
    }

    /* shows the tab in the lab (switches the board first, if it has another one) */
    function showTab(G, tab, done) {
        modules(['configuration.controller', 'program.controller', 'robot.controller'], function (CC, PC, RC) {
            function load() {
                try {
                    CC.configurationToBricklyWorkspace(tab.confXml);
                    G.setConfigurationXML(tab.confXml);
                    G.setConfigurationName(tab.confName);
                    $('#tabConfigurationName').text(tab.confName);
                    PC.programToBlocklyWorkspace(tab.progXml);
                    G.setProgram({ rc: 'ok', name: tab.name, programShared: false, lastChanged: tab.timestamp });
                    G.setProgramXML(tab.progXml);
                    G.setProgramSaved(tab.programSaved);
                    G.setConfigurationSaved(tab.confSaved);
                } catch (e) {
                    window.console && console.error('BlockCore: tab could not be shown', e);
                }
                // after the lab cleared the history of the loaded program (patchClearForUndo): the tab's own history
                setTimeout(function () {
                    var ws = G.getBlocklyWorkspace();
                    if (ws && tab.undo && ws.undoStack_) {
                        ws.undoStack_.length = 0;
                        Array.prototype.push.apply(ws.undoStack_, tab.undo);
                        ws.redoStack_.length = 0;
                        Array.prototype.push.apply(ws.redoStack_, tab.redo || []);
                    }
                    // loading may have marked the program or the configuration as changed
                    G.setProgramSaved(tab.programSaved);
                    G.setConfigurationSaved(tab.confSaved);
                    done && done();
                }, 60);
            }
            if (tab.robot && tab.robot !== G.getRobot()) {
                RC.switchRobot(tab.robot, {}, true, function () {
                    markActive(G);
                    load();
                });
            } else {
                load();
            }
        });
    }

    function switchToTab(G, index) {
        if (programTabs.busy || index === programTabs.active || !programTabs.list[index]) {
            return;
        }
        programTabs.busy = true;
        snapshotTab(G, programTabs.list[programTabs.active], true);
        programTabs.active = index;
        renderTabs(G);
        showTab(G, programTabs.list[index], function () {
            programTabs.busy = false;
            storeTabs();
            renderTabs(G);
        });
    }

    function addTab(G) {
        if (programTabs.busy) {
            return;
        }
        programTabs.busy = true;
        snapshotTab(G, programTabs.list[programTabs.active], true);
        modules(['program.controller'], function (PC) {
            // a new program with the robot configuration of the tab before (like "new" in the edit menu)
            PC.newProgram(true);
            setTimeout(function () {
                var tab = snapshotTab(G, { id: newTabId() }, true);
                programTabs.list.push(tab);
                programTabs.active = programTabs.list.length - 1;
                programTabs.busy = false;
                storeTabs();
                renderTabs(G);
            }, 80);
        });
    }

    function closeTab(G, index) {
        if (programTabs.busy || programTabs.list.length < 2) {
            return;
        }
        var wasActive = index === programTabs.active;
        programTabs.list.splice(index, 1);
        if (index < programTabs.active || (wasActive && programTabs.active >= programTabs.list.length)) {
            programTabs.active--;
        }
        if (!wasActive) {
            storeTabs();
            renderTabs(G);
            return;
        }
        programTabs.busy = true;
        renderTabs(G);
        showTab(G, programTabs.list[programTabs.active], function () {
            programTabs.busy = false;
            storeTabs();
            renderTabs(G);
        });
    }

    /* an unchanged new program: closing it loses nothing */
    function isEmptyTab(tab) {
        return tab.programSaved !== false || (tab.name === 'NEPOprog' && !/<block[^>]*type="(?!robControls_start|robControls_loopForever)/.test(tab.progXml || ''));
    }

    function renderTabs(G) {
        var bar = document.getElementById('bcProgramTabs');
        var t = tabsText(G);
        if (!bar) {
            var navigation = document.getElementById('tabNavigation');
            if (!navigation) {
                return;
            }
            bar = document.createElement('ul');
            bar.id = 'bcProgramTabs';
            bar.className = 'navbar-nav';
            bar.setAttribute('role', 'tablist');
            navigation.appendChild(bar);
            bar.addEventListener('click', function (event) {
                var target = event.target;
                var item = target.closest && target.closest('[data-tab]');
                if (target.closest && target.closest('.bc-tab-add')) {
                    event.preventDefault();
                    addTab(G);
                    return;
                }
                if (!item) {
                    return;
                }
                event.preventDefault();
                var index = programTabs.list.findIndex(function (tab) {
                    return tab.id === item.getAttribute('data-tab');
                });
                if (index < 0) {
                    return;
                }
                var close = target.closest('.bc-tab-close');
                if (close) {
                    var tab = programTabs.list[index];
                    if (index === programTabs.active) {
                        snapshotTab(G, tab, false);
                    }
                    if (!isEmptyTab(tab) && !close.classList.contains('bc-confirm')) {
                        // not saved: a second click closes it
                        close.classList.add('bc-confirm');
                        close.title = tabsText(G).confirmClose;
                        setTimeout(function () {
                            close.classList.remove('bc-confirm');
                            close.title = tabsText(G).close;
                        }, 3000);
                        return;
                    }
                    closeTab(G, index);
                    return;
                }
                switchToTab(G, index);
            });
            // middle click closes a tab, like in a browser
            bar.addEventListener('auxclick', function (event) {
                var item = event.button === 1 && event.target.closest && event.target.closest('[data-tab]');
                if (item) {
                    event.preventDefault();
                    var close = item.querySelector('.bc-tab-close');
                    close && close.click();
                }
            });
        }
        var html = programTabs.list.map(function (tab, index) {
            var active = index === programTabs.active;
            var unsaved = tab.programSaved === false || tab.confSaved === false;
            var name = String(tab.name || 'NEPOprog');
            return '<li class="nav-item bc-tab' + (active ? ' active' : '') + (programTabs.busy ? ' busy' : '') + '" data-tab="' + escapeHtml(tab.id) + '">' +
                '<a class="nav-link" href="#" role="tab" title="' + escapeHtml(name + (unsaved ? ' (' + t.unsaved + ')' : '')) + '">' +
                '<span class="bc-tab-name">' + escapeHtml(name) + '</span>' +
                (unsaved ? '<span class="bc-tab-dot" aria-label="' + escapeHtml(t.unsaved) + '">●</span>' : '') +
                (programTabs.list.length > 1 ? '<span class="bc-tab-close" role="button" title="' + escapeHtml(t.close) + '">×</span>' : '') +
                '</a></li>';
        }).join('');
        html += '<li class="nav-item bc-tab-add"><a class="nav-link" href="#" role="button" title="' + escapeHtml(t.add) + '">+</a></li>';
        if (bar.innerHTML !== html) {
            bar.innerHTML = html;
        }
    }

    function escapeHtml(text) {
        return String(text).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    /* once per second (setupTick): name and "saved" of the tab that is shown; every 10 seconds into localStorage */
    function tickTabs(G) {
        if (programTabs.busy || !programTabs.list.length) {
            return;
        }
        var tab = programTabs.list[programTabs.active];
        var name = G.getProgramName();
        var programSaved = !!G.isProgramSaved();
        var confSaved = !!G.isConfigurationSaved();
        if (tab.name !== name || tab.programSaved !== programSaved || tab.confSaved !== confSaved || tab.robot !== G.getRobot()) {
            tab.name = name;
            tab.programSaved = programSaved;
            tab.confSaved = confSaved;
            tab.robot = G.getRobot();
            renderTabs(G);
        }
        if (++programTabs.ticks % 10 === 0) {
            snapshotTab(G, tab, false);
            storeTabs();
        }
    }

    function setupProgramTabs(G) {
        if (document.getElementById('bcProgramTabs')) {
            return;
        }
        var stored = loadStoredTabs();
        // the program the lab shows at the start (a new one, or one the lab was opened with)
        var current = function () {
            return snapshotTab(G, { id: newTabId() }, false);
        };
        function persistOnLeave() {
            if (!programTabs.busy && programTabs.list[programTabs.active]) {
                snapshotTab(G, programTabs.list[programTabs.active], false);
                storeTabs();
            }
        }
        window.addEventListener('pagehide', persistOnLeave);
        document.addEventListener('visibilitychange', function () {
            if (document.hidden) {
                persistOnLeave();
            }
        });
        // wait until the lab has drawn its start program, then show the tabs of the last time
        programTabs.busy = true;
        setTimeout(function () {
            var start = current();
            var untouched = start.name === 'NEPOprog' && start.programSaved && isEmptyTab(start);
            if (stored && untouched) {
                programTabs.list = stored.list;
                programTabs.active = stored.active;
                renderTabs(G);
                showTab(G, programTabs.list[programTabs.active], function () {
                    programTabs.busy = false;
                    renderTabs(G);
                });
                return;
            }
            programTabs.list = stored ? stored.list.concat([start]) : [start];
            programTabs.active = programTabs.list.length - 1;
            programTabs.busy = false;
            storeTabs();
            renderTabs(G);
        }, 700);
    }

    /* ------------------------------------------------------------------ saving a program that was never saved */

    /*
     * An imported program (or an example) gets the name of its file and can be saved right away. The server's "save" replaces a program
     * of that name without asking, so the first "save" of a program that was never saved (no timestamp) is a "save as": if a program of
     * that name exists already, BlockCore asks before it replaces it.
     */
    function setupFirstSave() {
        modules(['program.controller', 'guiState.controller', 'program.model', 'message', 'log'], function (PC, G, PM, MSG, LOG) {
            if (!PC.saveToServer || PC.saveToServer.blockcoreFirstSave) {
                return;
            }
            var save = PC.saveToServer;
            var firstSave = function () {
                if (G.getProgramTimestamp() || G.isProgramStandard()) {
                    return save.apply(this, arguments);
                }
                var name = G.getProgramName();
                var account = G.getUserAccountName();
                var program = window.Blockly.Xml.domToText(window.Blockly.Xml.workspaceToDom(G.getBlocklyWorkspace()));
                var configName = !G.isConfigurationStandard() && !G.isConfigurationAnonymous() ? G.getConfigurationName() : undefined;
                var configXml = G.isConfigurationAnonymous() ? G.getConfigurationXML() : undefined;
                function saved(result) {
                    if (result.rc === 'ok') {
                        G.setProgramTimestamp(result.lastChanged);
                        G.setProgramSaved(true);
                        G.setConfigurationSaved(true);
                        LOG.info('saved program ' + name + ' for the first time');
                    }
                    MSG.displayInformation(result, 'MESSAGE_EDIT_SAVE_PROGRAM', result.message, name);
                }
                PM.saveAsProgramToServer(name, account, program, configName, configXml, '', function (result) {
                    if (result.rc === 'ok' || result.cause !== 'ORA_PROGRAM_SAVE_AS_ERROR_PROGRAM_EXISTS') {
                        saved(result);
                        return;
                    }
                    // a program of this name exists: replace it only if the user wants that
                    $('#show-message-confirm').one('shown.bs.modal', function () {
                        $('#confirm').off().on('click', function (event) {
                            event.preventDefault();
                            PM.saveProgramToServer(name, account, program, configName, configXml, result.lastChanged, saved);
                        });
                        $('#confirmCancel').off().on('click', function (event) {
                            event.preventDefault();
                            $('.modal').modal('hide');
                        });
                    });
                    MSG.displayPopupMessage('ORA_PROGRAM_SAVE_AS_ERROR_PROGRAM_EXISTS',
                        window.Blockly.Msg.POPUP_BACKGROUND_REPLACE || 'A program with the same name already exists! <br> Would you like to replace it?',
                        window.Blockly.Msg.POPUP_REPLACE, window.Blockly.Msg.POPUP_CANCEL);
                });
            };
            firstSave.blockcoreFirstSave = true;
            PC.saveToServer = firstSave;
        });
    }

    /* ------------------------------------------------------------------ once per second, while the window is shown */

    /*
     * The robot and the language can change elsewhere (loading a program, the lab's own menus): keep the check marks and menu texts
     * right; a new program workspace gets the block size once (zooming by hand stays possible). Nothing of this is needed while the
     * window is minimized or covered, so the tick does nothing then (CPU, battery).
     * A tick that comes much too late means the PC was asleep (or the window was hidden for a long time): then check that the BlockCore
     * server is still there, also when the window is shown again.
     */
    function setupTick(G) {
        var last = Date.now();
        setInterval(function () {
            var now = Date.now();
            var late = now - last > 15000;
            last = now;
            if (document.hidden) {
                return;
            }
            markActive(G);
            updateMenuTexts(G);
            applyBlockScale(false);
            try {
                tickTabs(G);
            } catch (e) {
                // the tabs are not ready yet
            }
            if (late) {
                checkServer(G);
            }
        }, 1000);
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden) {
                checkServer(G);
            }
        });
    }

    /* ------------------------------------------------------------------ connection to the BlockCore server */

    var LOST_TEXT = {
        de: { lost: 'Keine Verbindung zu BlockCore. Schließe dieses Fenster und starte BlockCore neu.', retry: 'Erneut versuchen' },
        en: { lost: 'No connection to BlockCore. Close this window and start BlockCore again.', retry: 'Try again' }
    };

    /*
     * Without its server the lab does nothing on a click (upload, save, open). That happened after the PC woke up from sleep, when an
     * older launcher took the window for closed and stopped the server. Say so, instead of doing nothing.
     */
    function checkServer(G) {
        fetch('/blockcore/version.json', { cache: 'no-store' })
            .then(function (response) {
                if (!response.ok) {
                    throw new Error(String(response.status));
                }
                var note = document.getElementById('blockcoreLost');
                if (note) {
                    // the server is back (BlockCore was started again): the page belongs to the old server, load it again
                    location.reload();
                }
            })
            .catch(function () {
                showConnectionLost(G);
            });
    }

    function showConnectionLost(G) {
        if (document.getElementById('blockcoreLost')) {
            return;
        }
        var t = LOST_TEXT[language(G)] || LOST_TEXT.en;
        var note = document.createElement('div');
        note.id = 'blockcoreLost';
        note.setAttribute('role', 'alert');
        note.innerHTML = '<span class="bc-lost-icon"></span><span class="bc-lost-text"></span><button type="button" class="bc-lost-retry"></button>';
        note.querySelector('.bc-lost-text').textContent = t.lost;
        note.querySelector('.bc-lost-retry').textContent = t.retry;
        note.querySelector('.bc-lost-retry').addEventListener('click', function () {
            checkServer(G);
        });
        document.body.appendChild(note);
    }
})();
