const linePunctuation = /[\s，,。；;：:、！？!?—"“”'‘’]/;
const descriptiveConstraint =
  /(保留|围绕|展开|对照|关系|结构|主旨|意境|情绪|不得|不要|避免|通过)/;

export function literalPoemConstraints(
  constraints: string[],
  maxLength: number
): string[] {
  return constraints
    .map((constraint) => constraint.trim())
    .filter(
      (constraint) =>
        constraint.length > 0 &&
        Array.from(constraint).length <= maxLength &&
        !linePunctuation.test(constraint) &&
        !descriptiveConstraint.test(constraint)
    );
}
