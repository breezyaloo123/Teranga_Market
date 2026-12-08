export default function PageIntro({ eyebrow, title, description, children }) {
  return (
    <section className="page-intro">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <div className="page-intro-row">
        <div>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {children && <div className="page-actions">{children}</div>}
      </div>
    </section>
  );
}
