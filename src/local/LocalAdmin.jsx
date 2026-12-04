import { useState, useEffect } from 'react';
import { connect, disconnect } from './editorSession.js';
import AdminRoom from '../components/AdminRoom.jsx';
import '../admin.css';
export default function LocalAdmin() {
  const [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    const close = () => setReady(false);
    window.addEventListener('purissa:disconnect', close);
    return () => window.removeEventListener('purissa:disconnect', close);
  }, []);
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget,
      data = new FormData(form);
    setBusy(true);
    setError('');
    try {
      await connect(Object.fromEntries(data));
      form.reset();
      setReady(true);
    } catch (error) {
      setError(
        error.message +
          ' Check endpoint, bucket permissions and CORS settings.',
      );
    } finally {
      setBusy(false);
    }
  }
  if (ready)
    return (
      <>
        <div className="local-connection">
          <span>R2 connected · changes go live on Save</span>
          <button
            onClick={() => {
              if (confirm('Disconnect and discard unsaved changes?')) {
                disconnect();
                setReady(false);
              }
            }}
          >
            Disconnect
          </button>
        </div>
        <AdminRoom />
      </>
    );
  return (
    <main className="admin-login">
      <div className="admin-login-card">
        <img src="/assets/brand/purissa-logo.jpg" alt="Purissa" />
        <h1>Local Admin</h1>
        <p>
          Connect to your R2 bucket. Credentials and edits stay in memory for
          this session. Nothing is saved on this device.
        </p>
        <form onSubmit={submit} autoComplete="off">
          <label>
            R2 S3 endpoint
            <input
              name="endpoint"
              type="url"
              required
              placeholder="https://ACCOUNT_ID.r2.cloudflarestorage.com"
            />
          </label>
          <label>
            Bucket
            <input name="bucket" required defaultValue="purissa-media" />
          </label>
          <label>
            Public media address
            <input
              name="publicBase"
              type="url"
              required
              placeholder="https://media.purissa-sakyant.id"
            />
          </label>
          <label>
            Access key ID
            <input name="accessKey" required autoComplete="off" />
          </label>
          <label>
            Secret access key
            <input
              name="secretKey"
              type="password"
              required
              autoComplete="off"
            />
          </label>
          {error && (
            <p role="alert" className="admin-error">
              {error}
            </p>
          )}
          <button className="button gold" disabled={busy}>
            {busy ? 'Connecting…' : 'Connect'}
          </button>
        </form>
        <p>No SQLite, local media library or separate Publish action.</p>
      </div>
    </main>
  );
}
