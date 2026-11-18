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
    <Link href={`/groups/${props.id}`} className="path-lesson">
      <span className="group-name">{props.name}</span>
      <span className="path-status">
        <span aria-hidden="true">🔥 {props.streak}</span>
        <span className="sr-only">Streak: {pluralize(props.streak, "day")}</span> · {props.finishedToday} of {props.rosterSize} done today
      </span>
    </Link>
  );
}
