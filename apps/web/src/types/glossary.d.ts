declare module "virtual:glossary" {
  const definitions: Record<import("@/lib/glossary").Term, string>;
  export default definitions;
}
