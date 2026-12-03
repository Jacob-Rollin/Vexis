/* eslint-disable */
/**
 * PLACEHOLDER — run `npx convex dev` to regenerate.
 * @module
 */
export const api = anyApi();
export const internal = anyApi();
export const components = {
  auth: stubComponent("auth"),
  authPassword: stubComponent("authPassword"),
  authUsername: stubComponent("authUsername"),
};

function anyApi() {
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop === "string" && prop.startsWith("_")) return undefined;
        return new Proxy(
          {},
          {
            get(_t, name) {
              return `${String(prop)}:${String(name)}`;
            },
          },
        );
      },
    },
  );
}

function stubComponent(name) {
  return {
    public: new Proxy(
      {},
      {
        get(_t, fn) {
          return `${name}/public:${String(fn)}`;
        },
      },
    ),
  };
}
