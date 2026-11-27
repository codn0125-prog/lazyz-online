export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function won(value: number) {
  return `${value.toLocaleString("ko-KR")}원`;
}
