// Ô tròn chữ cái đầu của tên.
export default function Avatar({ name, size = 30 }: { name: string; size?: number }) {
  const words = name.trim().split(/\s+/);
  const letters = (words.length > 1 ? words[words.length - 2][0] + words[words.length - 1][0] : words[0].slice(0, 2)).toUpperCase();
  return (
    <span
      className="person-avatar"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden="true"
    >
      {letters}
    </span>
  );
}
