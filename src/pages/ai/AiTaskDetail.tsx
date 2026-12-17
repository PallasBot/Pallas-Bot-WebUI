export default function TaskDetail({ label, text }: { label: string; text: string }) {
  if (text.length <= 120 && text.split("\n").length <= 3) {
    return <p className="whitespace-pre-wrap">{label}：{text}</p>;
  }
  return (
    <details>
      <summary className="cursor-pointer py-1 font-medium">{label}</summary>
      <p className="mt-1 whitespace-pre-wrap">{text}</p>
    </details>
  );
}
