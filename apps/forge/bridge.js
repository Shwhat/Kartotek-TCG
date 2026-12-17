// Replaces app.js start() only in the sandboxed editor build. No cookies,
// localStorage, server credentials, URL navigation or host RPC in this realm.
window.addEventListener('message', async function connect(event) {
  if (event.source !== parent || event.data !== 'kartotek-editor' || !event.ports[0]) return;
  window.removeEventListener('message',connect);
  const port = event.ports[0];
  let currentTheme, previous, timer;
  const snapshot = () => {
    const {autosave,theme,...settings} = PREFS;
    return JSON.stringify({...projectAutosave(),library:{...SAVED,settings}});
  };
  const check = () => {
    const value = snapshot();
    if (value !== previous) {
      previous = value;
      port.postMessage({changed:true});
    }
  };
  port.onmessage = async ({data}) => {
    try {
      if (data.action === 'hello') {
        port.postMessage({id:data.id,value:document.querySelector('meta[name=kartotek-handshake]').content});
        return;
      }
      if (data.action === 'init') {
        const {project,theme} = data;
        const library = project?.library;
        const records = {
          'prefs.json': {...library?.settings,theme},
          'labels.json':library?.labels,
          'presets.json':library?.presets,
          'arrangements.json':library?.arrangements
        };
        host.read = async name => clone(records[name] ?? null);
        host.write = async (name,value) => { records[name] = clone(value); };
        host.library = async () => {};
        currentTheme = theme;
        toggleTheme = () => flash('Change the theme in workspace settings.');
        await start();
        if (project) { initProject(project); render(); applyView(); }
        previous = snapshot();
        timer = setInterval(check,500);
        for (const name of ['input','change','click','keyup','pointerup'])
          document.addEventListener(name,check);

      } else if (data.action === 'theme') {
        check();
        currentTheme = data.theme;
        PREFS.theme = currentTheme;
        applyTheme();
      } else if (data.action === 'dispose') {
        clearInterval(timer);
        clearTimeout(autosaveTimer);
        clearTimeout(prefsTimer);
        port.close();
        return;
      }
      previous = snapshot();
      port.postMessage({id:data.id,value:previous});
    } catch {
      port.postMessage({id:data.id,error:true});
    }
  };
});
