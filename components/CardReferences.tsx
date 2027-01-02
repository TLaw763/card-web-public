import Link from "next/link";
import { useId } from "react";
import type { CardApiReferenceTarget } from "@enigmic-co/card-api-contracts";
import { archetypeDetailPath } from "@/lib/archetypes";
import { treatedAsScope, type ReferencesSection } from "@/lib/card-references";
import { cardDetailPath } from "@/lib/detail-url";

const count = new Intl.NumberFormat("en-US").format;
const linkClass = "underline underline-offset-4 hover:text-foreground";

function CardLinks({ cards }: { cards: CardApiReferenceTarget[] }) {
  return (
    <>
      {cards.map((card, index) => (
        <span key={card.id}>
          {index > 0 ? ", " : null}
          <Link href={cardDetailPath(card.id)} className={linkClass}>
            {card.name}
          </Link>
        </span>
      ))}
    </>
  );
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[9rem_1fr] sm:gap-3">
      <dt className="text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground sm:pt-0.5">
        {term}
      </dt>
      <dd className="m-0 text-sm leading-relaxed">{children}</dd>
    </div>
  );
}

/**
 * What the card's text names and who names it (card-api A2), after the card
 * text. Read from card text by a parser, so it carries the same note as
 * "Can be hit by" (D-084).
 */
export function CardReferences({ references }: { references: ReferencesSection }) {
  const headingId = useId();
  const { mentions, supports, treatedAs, mentionedBy, mentionedByCount, treatedAsBy } =
    references;
  const unnamed = mentionedByCount - mentionedBy.length;

  return (
    <section className="enigmic-card-detail-section" aria-labelledby={headingId}>
      <h2 id={headingId} className="enigmic-card-detail-section-title">
        Card references
      </h2>
      <dl className="m-0 space-y-3">
        {treatedAs.length > 0 ? (
          <Row term="Treated as">
            <ul className="m-0 list-none space-y-1 p-0">
              {treatedAs.map((link) => {
                const scope = treatedAsScope(link);
                return (
                  <li key={`${link.kind}-${link.target.id}-${link.scope}`}>
                    <Link
                      href={
                        link.kind === "archetype"
                          ? archetypeDetailPath(link.target)
                          : cardDetailPath(link.target.id)
                      }
                      className={linkClass}
                    >
                      {link.kind === "archetype"
                        ? `a “${link.target.name}” card`
                        : `“${link.target.name}”`}
                    </Link>
                    {scope ? (
                      <span className="text-muted-foreground"> {scope}</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Row>
        ) : null}
        {mentions.length > 0 ? (
          <Row term="Mentions">
            <CardLinks cards={mentions} />
          </Row>
        ) : null}
        {supports.length > 0 ? (
          <Row term="Supports">
            {supports.map((archetype, index) => (
              <span key={archetype.id}>
                {index > 0 ? ", " : null}
                <Link href={archetypeDetailPath(archetype)} className={linkClass}>
                  {archetype.name}
                </Link>
              </span>
            ))}
          </Row>
        ) : null}
        {mentionedByCount > 0 ? (
          <Row term={`Mentioned by ${count(mentionedByCount)}`}>
            <CardLinks cards={mentionedBy} />
            {unnamed > 0 ? (
              <span className="text-muted-foreground">, and {count(unnamed)} more</span>
            ) : null}
          </Row>
        ) : null}
        {treatedAsBy.length > 0 ? (
          <Row term="Treated as this by">
            <ul className="m-0 list-none space-y-1 p-0">
              {treatedAsBy.map((link) => {
                const scope = treatedAsScope(link);
                return (
                  <li key={`${link.card.id}-${link.scope}`}>
                    <Link href={cardDetailPath(link.card.id)} className={linkClass}>
                      {link.card.name}
                    </Link>
                    {scope ? (
                      <span className="text-muted-foreground"> ({scope})</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Row>
        ) : null}
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">
        Read from card text, not official rulings.
      </p>
    </section>
  );
}
