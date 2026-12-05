import { useEffect, useState } from 'react';

export default function Walkthrough() {
  const [steps, setSteps] = useState([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const current = steps[index];

  useEffect(() => {
    const request = new AbortController();
    fetch('/api/walkthrough', { signal: request.signal })
      .then(response => {
        if (!response.ok) throw new Error('Walkthrough unavailable');
        return response.json();
      })
      .then(data => { if (!request.signal.aborted) setSteps(data.steps); })
      .catch(() => { if (!request.signal.aborted) setError(true); });
    return () => request.abort();
  }, [attempt]);

  return <main>
    <header><div><span className="eyebrow">PUBLIC WALKTHROUGH</span><h1>CloudForge</h1></div></header>
    <section className="hero"><div>
      <h2>From Dockerfile to deployment</h2>
      <p>Explore a simulated build and deployment. This read-only example never runs Docker or accepts repository URLs.</p>
    </div></section>
    {error && <p className="notice" role="alert">The walkthrough couldn’t load. <button onClick={() => {
      setError(false); setAttempt(number => number + 1);
    }}>Retry</button></p>}
    {!current && !error && <p role="status">Loading the walkthrough…</p>}
    {current && <>
      <nav className="project-list" aria-label="Deployment stages">
        {steps.map((step, stepIndex) => <button key={step.id} className="secondary" type="button"
          aria-pressed={index === stepIndex} onClick={() => setIndex(stepIndex)}>{step.title}</button>)}
      </nav>
      <section className="card workspace" aria-live="polite">
        <div className="row"><h2>{current.title}</h2><span className="badge">{current.status}</span></div>
        <p>{current.detail}</p>
        <section className="logs"><h3>Simulated output</h3><pre>{current.log}</pre></section>
        <button type="button" onClick={() => setIndex(index < steps.length - 1 ? index + 1 : 0)}>
          {index < steps.length - 1 ? 'Next stage' : 'Restart walkthrough'}
        </button>
      </section>
    </>}
  </main>;
}
