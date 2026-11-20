import { pluralize } from "@/lib/plural";
import Link from "next/link";
import { Icon } from "@/components/Icon";

export function GroupCard(props: {
  id: string;
  name: string;
  streak: number;
  finishedToday: number;
  rosterSize: number;
}) {
  const all = props.rosterSize > 0 && props.finishedToday >= props.rosterSize;
  return (
    <Link href={`/groups/${props.id}`} className="team-tile">
      <span className="team-tile-flame" aria-hidden="true">
        <Icon name="flame" size={22} />
        <span className="team-tile-num">{props.streak}</span>
      </span>
      <span className="team-tile-body">
        <span className="group-name">{props.name}</span>
        <span className="group-meta">
          <span>
            <span aria-hidden="true">{props.streak} day streak</span>
            <span className="sr-only">Streak: {pluralize(props.streak, "day")}</span>
          </span>{" "}
          <span className={all ? "group-meta-done" : undefined}>
            {props.finishedToday} of {props.rosterSize} done today
          </span>
        </span>
      </span>
      <span className="team-tile-go" aria-hidden="true">
        ›
      </span>
    </Link>
  );
}
