import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import './style.css';
import Walkthrough from './Walkthrough';

const api = axios.create({ baseURL: '/api' });
const getToken = () => localStorage.getItem('cloudforge-token') || localStorage.getItem('token');
const headers = () => ({ Authorization: `Bearer ${getToken()}` });
const errorText = error => {
  if (!axios.isAxiosError(error) && error instanceof Error) return error.message;
  const detail = error.response?.data?.detail;
  return typeof detail === 'string' ? detail : 'The request failed. Check the fields or local API and try again.';
};

function SignIn({ onLogin }) {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [register, setRegister] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(event) {
    event.preventDefault();
    setMessage('');
    try {
      if (register) {
        await api.post('/auth/register', form);
        setRegister(false);
        setMessage('Local account created. Sign in to continue.');
      } else {
        const { data } = await api.post('/auth/login', { email: form.email, password: form.password });
        localStorage.setItem('cloudforge-token', data.access_token);
        onLogin();
      }
    } catch (error) { setMessage(errorText(error)); }
  }
  return <main className="auth"><section className="panel">
    <h1>CloudForge</h1><p>Build and run trusted repositories on your local Docker engine.</p>
    <form onSubmit={submit}>
      {register && <label>Name<input required value={form.name} onChange={e => setForm({...form, name:e.target.value})}/></label>}
      <label>Email<input type="email" autoComplete="username" required value={form.email} onChange={e => setForm({...form, email:e.target.value})}/></label>
      <label>Password<input type="password" autoComplete={register ? 'new-password' : 'current-password'} required value={form.password} onChange={e => setForm({...form, password:e.target.value})}/></label>
      <button>{register ? 'Register local account' : 'Sign in'}</button>
      <button type="button" className="secondary" onClick={() => { setRegister(!register); setMessage(''); }}>
        {register ? 'Back to sign in' : 'Create local account'}
      </button>
    </form>
    {message && <p role="status">{message}</p>}
  </section></main>;
}

function App() {
  const [logged, setLogged] = useState(Boolean(getToken()));
  const [projects, setProjects] = useState([]);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ name:'', repository_url:'', default_branch:'main' });
  const [builds, setBuilds] = useState([]);
  const [deployments, setDeployments] = useState([]);
  const [logs, setLogs] = useState(null);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);

  function signOut() {
    localStorage.removeItem('cloudforge-token');
    localStorage.removeItem('token');
    setLogged(false);
    setSelected(null);
    setProjects([]);
    setLogs(null);
    setNotice(null);
  }

  useEffect(() => {
    if (!logged) return;
    const controller = new AbortController();
    api.get('/projects', { headers:headers(), signal:controller.signal }).then(({data}) => {
      if (!controller.signal.aborted) setProjects(data);
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error.response?.status === 401) signOut();
      else setNotice({ error: true, text: errorText(error) });
    });
    return () => controller.abort();
  }, [logged]);

  async function loadRuns(project) {
    const options = { headers: headers() };
    const [buildsResult, deploymentsResult] = await Promise.all([
      api.get(`/projects/${project.id}/builds`, options),
      api.get(`/projects/${project.id}/deployments`, options),
    ]);
    setBuilds(buildsResult.data);
    setDeployments(deploymentsResult.data);
  }

  async function action(label, callback) {
    setBusy(label);
    setNotice(null);
    try {
      const message = await callback();
      if (message) setNotice({ text: message });
    } catch (error) {
      if (error.response?.status === 401) signOut();
      else setNotice({ error: true, text: errorText(error) });
    } finally { setBusy(''); }
  }

  function openProject(project) {
    setSelected(project);
    setBuilds([]);
    setDeployments([]);
    setLogs(null);
    action('Loading project', () => loadRuns(project));
  }

  function create(event) {
    event.preventDefault();
    action('Saving project', async () => {
      const { data } = await api.post('/projects', form, {headers: headers()});
      setProjects(previous => [data, ...previous]);
      setForm({ name:'', repository_url:'', default_branch:'main' });
      setSelected(data);
      setBuilds([]);
      setDeployments([]);
      setLogs(null);
      return 'Project created.';
    });
  }

  function build() {
    action('Building image', async () => {
      const { data } = await api.post(`/projects/${selected.id}/builds`, {}, {headers:headers()});
      await loadRuns(selected);
      if (data.status !== 'SUCCESS') {
        setLogs({title:`Build ${data.id} logs`, text:data.logs});
        throw new Error('Build failed. The build log contains the details.');
      }
      return 'Build succeeded. Launch the image from the build list.';
    });
  }

  function launch(buildId) {
    action('Launching container', async () => {
      try {
        await api.post(`/projects/${selected.id}/deploy`, {build_id: buildId}, {headers:headers()});
      } finally { await loadRuns(selected); }
      return 'Container is running. Open container logs to inspect it.';
    });
  }

  function inspect(kind, id) {
    action('Loading logs', async () => {
      const {data} = await api.get(`/${kind}/${id}/logs`, {headers:headers()});
      setLogs({title:`${kind === 'builds' ? 'Build' : 'Container'} ${id} logs`, text:data.logs || 'No log output yet.'});
    });
  }

  function stop(id) {
    action('Stopping container', async () => {
      await api.post(`/deployments/${id}/stop`, {}, {headers:headers()});
      await loadRuns(selected);
      return 'Container stopped.';
    });
  }

  if (!logged) return <SignIn onLogin={() => setLogged(true)}/>;

  return <main>
    <header><div><span className="eyebrow">LOCAL DEPLOYMENTS</span><h1>CloudForge</h1></div><button className="secondary" onClick={signOut}>Sign out</button></header>
    <section className="hero"><div><h2>Projects</h2><p>Build → launch → inspect logs → stop.</p></div></section>
    <form className="project-form" onSubmit={create} aria-label="New project">
      <label>Project name<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
      <label>Approved GitHub URL<input type="url" required value={form.repository_url} onChange={e=>setForm({...form,repository_url:e.target.value})}/></label>
      <label>Branch<input required value={form.default_branch} onChange={e=>setForm({...form,default_branch:e.target.value})}/></label>
      <button disabled={Boolean(busy)}>Add project</button>
    </form>
    <div className="grid project-list">{projects.map(project => <button key={project.id} type="button" className="secondary"
      aria-pressed={selected?.id === project.id} disabled={Boolean(busy)} onClick={() => openProject(project)}>{project.name}</button>)}</div>
    {busy && <p className="notice" role="status">{busy}…</p>}
    {notice && <p className="notice" role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    {selected && <section className="card workspace" aria-label="Project workflow">
      <div className="row"><div><h2>{selected.name}</h2><code>{selected.repository_url} · {selected.default_branch}</code></div>
        <button type="button" onClick={build} disabled={Boolean(busy)}>Build image</button></div>
      <h3>Builds</h3>
      {!builds.length && <p>No builds yet.</p>}
      {builds.map(item => <div className="row run" key={item.id}>
        <span>Build {item.id} · <strong>{item.status}</strong></span>
        <div className="run-actions">
          <button className="secondary" disabled={Boolean(busy)} onClick={() => inspect('builds', item.id)}>Build logs</button>
          {item.status === 'SUCCESS' && <button disabled={Boolean(busy)} onClick={() => launch(item.id)}>Launch container</button>}
        </div>
      </div>)}
      <h3>Deployments</h3>
      {!deployments.length && <p>No containers launched.</p>}
      {deployments.map(item => <div className="row run" key={item.id}>
        <span>Container {item.id} · <strong>{item.status}</strong></span>
        {item.status === 'RUNNING' && <div className="run-actions">
          <button className="secondary" disabled={Boolean(busy)} onClick={() => inspect('deployments', item.id)}>Container logs</button>
          <button className="secondary" disabled={Boolean(busy)} onClick={() => stop(item.id)}>Stop container</button>
        </div>}
      </div>)}
      {logs && <section className="logs" aria-label={logs.title}><h3>{logs.title}</h3><pre>{logs.text}</pre></section>}
    </section>}
  </main>;
}

createRoot(document.getElementById('root')).render(
  import.meta.env.VITE_CLOUDFORGE_PUBLIC_DEMO === 'true' ? <Walkthrough /> : <App />
);
