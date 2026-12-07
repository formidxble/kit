// Guardado en Google Drive con el permiso mínimo (drive.file): la app solo ve los
// archivos que ella misma crea, dentro de una carpeta propia.
// Para activarlo hace falta un "ID de cliente OAuth" de Google Cloud (ver README).

// Si quieres dejarlo fijo para todos, pega aquí tu ID de cliente:
export const DEFAULT_CLIENT_ID = '';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const UP = 'https://www.googleapis.com/upload/drive/v3';
const K_ID = 'muebles.drive.clientId', K_FOLDER = 'muebles.drive.folder';

let token = null, tokenExp = 0, gisPromise = null, folderCache = null;

export const drive = {
  get clientId() { return localStorage.getItem(K_ID) || DEFAULT_CLIENT_ID; },
  set clientId(v) { v ? localStorage.setItem(K_ID, v.trim()) : localStorage.removeItem(K_ID); token = null; },
  get folderName() { return localStorage.getItem(K_FOLDER) || 'Kit Muebles'; },
  set folderName(v) { v ? localStorage.setItem(K_FOLDER, v.trim()) : localStorage.removeItem(K_FOLDER); folderCache = null; },
  get configured() { return !!this.clientId; },
  get connected() { return !!token && Date.now() < tokenExp - 60e3; },

  // Carga la librería de Google con anticipación: el popup de permiso debe abrirse
  // directo desde el toque del usuario o el navegador lo bloquea.
  preload() {
    if (!this.configured) return Promise.resolve();
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    gisPromise ||= new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = res;
      s.onerror = () => { gisPromise = null; rej(new Error('No se pudo cargar Google (¿sin conexión?)')); };
      document.head.append(s);
    });
    return gisPromise;
  },

  auth() {
    if (this.connected) return Promise.resolve(token);
    if (!this.configured) return Promise.reject(new Error('Falta configurar el ID de cliente de Google'));
    const request = () => new Promise((res, rej) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: this.clientId, scope: SCOPE,
        callback: r => {
          if (r.error) return rej(new Error(r.error_description || r.error));
          token = r.access_token; tokenExp = Date.now() + (r.expires_in || 3600) * 1000; res(token);
        },
        error_callback: e => rej(new Error(e?.type === 'popup_closed' ? 'Se cerró la ventana de Google' : (e?.message || 'No se pudo conectar con Google'))),
      });
      client.requestAccessToken({ prompt: '' });
    });
    if (window.google?.accounts?.oauth2) return request();
    return this.preload().then(request);
  },

  disconnect() {
    if (token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(token, () => {});
    token = null; folderCache = null;
  },

  async api(url, opts = {}, retry = true) {
    const tk = await this.auth();
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + tk } });
    if (r.status === 401 && retry) { token = null; return this.api(url, opts, false); }
    if (!r.ok) {
      let msg = r.status + '';
      try { msg = (await r.json()).error?.message || msg; } catch {}
      const e = new Error('Drive: ' + msg); e.status = r.status; throw e;
    }
    return r;
  },

  async folder() {
    if (folderCache) return folderCache;
    const name = this.folderName.replace(/'/g, "\\'");
    const q = encodeURIComponent(`name='${name}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const r = await (await this.api(`${API}/files?q=${q}&fields=files(id,name)&spaces=drive`)).json();
    if (r.files?.length) return (folderCache = r.files[0].id);
    const c = await (await this.api(`${API}/files?fields=id`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: this.folderName, mimeType: 'application/vnd.google-apps.folder' }),
    })).json();
    return (folderCache = c.id);
  },

  async list() {
    const f = await this.folder();
    const q = encodeURIComponent(`'${f}' in parents and trashed=false`);
    const r = await (await this.api(`${API}/files?q=${q}&orderBy=modifiedTime desc&pageSize=200&fields=files(id,name,modifiedTime,size)`)).json();
    return r.files || [];
  },

  async open(id) {
    const r = await this.api(`${API}/files/${id}?alt=media`);
    return r.json();
  },

  async remove(id) {
    await this.api(`${API}/files/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
  },

  // Crea o actualiza el archivo del proyecto. Devuelve el id del archivo en Drive.
  async save(project) {
    const name = (project.name || 'Proyecto').replace(/[\\/:*?"<>|]/g, '-') + '.muebles.json';
    const data = JSON.stringify(project);
    const b = 'kit' + Math.random().toString(36).slice(2);
    const body = (meta) => `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${data}\r\n--${b}--`;
    const headers = { 'Content-Type': `multipart/related; boundary=${b}` };
    if (project.driveId) {
      try {
        const r = await (await this.api(`${UP}/files/${project.driveId}?uploadType=multipart&fields=id,trashed`, { method: 'PATCH', headers, body: body({ name }) })).json();
        if (!r.trashed) return r.id;
      } catch (e) { if (e.status !== 404 && e.status !== 403) throw e; }
    }
    const parent = await this.folder();
    const r = await (await this.api(`${UP}/files?uploadType=multipart&fields=id`, { method: 'POST', headers, body: body({ name, parents: [parent], mimeType: 'application/json' }) })).json();
    return r.id;
  },
};
