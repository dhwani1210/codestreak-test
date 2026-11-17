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
      <span>{props.name}</span>
      <span className="path-status">
        🔥 {props.streak} · {props.finishedToday} of {props.rosterSize} done today
      </span>
    </Link>
  );
}
