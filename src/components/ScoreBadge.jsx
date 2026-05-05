import Badge from "./Badge.jsx";

export default function ScoreBadge({ score }) {
  const tone =
    score >= 8
      ? "success"
      : score >= 5
        ? "warning"
        : "danger";

  return <Badge tone={tone}>{score}/10</Badge>;
}
