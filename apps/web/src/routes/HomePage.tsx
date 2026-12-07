import { useEffect, useState, type CSSProperties } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";

import { rememberHomeArtwork } from "../assets/artworks";
import type { AppShellContext } from "../app/AppShell";
import { ScrollFrame } from "../app/ScrollFrame";
import { useProjectRepository } from "../lib/db/ProjectRepositoryContext";
import type { ProjectSummary } from "../lib/db/projectRepository";

export function HomePage() {
  const { artwork, artworkShown, setArtworkShown } = useOutletContext<AppShellContext>();
  const [animateArtwork] = useState(!artworkShown);
  const repository = useProjectRepository();
  const navigate = useNavigate();
  const [recent, setRecent] = useState<ProjectSummary | null>(null);

  useEffect(() => {
    rememberHomeArtwork(artwork.id);
    setArtworkShown(true);
  }, [artwork.id, setArtworkShown]);

  useEffect(() => {
    let active = true;
    void repository.listProjects().then((items) => {
      if (active) setRecent(items[0] ?? null);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [repository]);

  return (
    <section className="cinema-home" aria-labelledby="home-title" data-artwork={artwork.id}
      style={{ "--artwork-background": `url("${artwork.small}")` } as CSSProperties}>
      <ScrollFrame className="cinema-frame" />
      <div className="cinema-inner">
        <div className="cinema-content">
          <h1 id="home-title">琢句</h1>
          <p>把生活里的念头写成一首诗。</p>
          <div className="cinema-actions">
            <button type="button" className="primary-action button-reset" onClick={() => navigate("/start")}>开始写</button>
            {recent && <Link className="cinema-resume" to={`/workspace/${recent.id}`}>
              <span>继续写</span>
              <strong>{recent.title || "未命名诗稿"}</strong>
            </Link>}
          </div>
        </div>
        <figure className="cinema-artwork">
          <div className="artwork-mount">
            <picture className={`cinema-image${animateArtwork ? " animates" : ""}`}>
              <source media="(max-width: 700px)" srcSet={artwork.small} />
              <img alt={`《${artwork.title}》`} fetchPriority="high" src={artwork.image} />
            </picture>
            <ScrollFrame />
          </div>
          <figcaption className="cinema-credit">
            <span>{artwork.credit}</span>
            <a href={artwork.source} target="_blank" rel="noreferrer">《{artwork.title}》</a>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
