import { pluralize } from "@/lib/plural";
import Link from "next/link";

export function GroupCard(props: {
  id: string;
  name: string;
  streak: number;
  finishedToday: number;
  rosterSize: number;
}) {
  return (
    <Link href={`/groups/${props.id}`} className="group-row">
      <span className="group-name">{props.name}</span>
      <span className="group-meta">
        <span>
          <span aria-hidden="true">
            <span className="mini-streak">{props.streak}</span> day streak
          </span>
          <span className="sr-only">Streak: {pluralize(props.streak, "day")}</span>
        </span>{" "}
        <span>
          {props.finishedToday} of {props.rosterSize} done today
        </span>
      </span>
    </Link>
  );
}
