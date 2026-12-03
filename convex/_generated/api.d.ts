/* eslint-disable */
/**
 * PLACEHOLDER — run `npx convex dev` to regenerate.
 * @module
 */
import type { FunctionReference } from "convex/server";

export declare const api: {
  auth: {
    signOut: FunctionReference<"mutation", "public", any, any>;
    refreshSession: FunctionReference<"mutation", "public", any, any>;
    isAuthenticated: FunctionReference<"query", "public", any, any>;
    signUpWithUsernamePassword: FunctionReference<"mutation", "public", any, any>;
    signInWithUsernamePassword: FunctionReference<"mutation", "public", any, any>;
    changePassword: FunctionReference<"mutation", "public", any, any>;
  };
  profiles: {
    getMyProfile: FunctionReference<"query", "public", any, any>;
    getByUsername: FunctionReference<"query", "public", any, any>;
    bootstrapProfile: FunctionReference<"mutation", "public", any, any>;
    setStatus: FunctionReference<"mutation", "public", any, any>;
    loggedInUsername: FunctionReference<"query", "public", any, any>;
  };
  users: Record<string, never>;
};

export declare const internal: {
  users: {
    createUser: FunctionReference<"mutation", "internal", any, any>;
    getUsernameForUser: FunctionReference<"query", "internal", any, any>;
    ensureProfile: FunctionReference<"mutation", "internal", any, any>;
    onSignIn: FunctionReference<"mutation", "internal", any, any>;
  };
};

export declare const components: {
  auth: any;
  authPassword: any;
  authUsername: {
    public: {
      getUsername: FunctionReference<"query", "internal", any, any>;
      getUserIdByUsername: FunctionReference<"query", "internal", any, any>;
      setUsername: FunctionReference<"mutation", "internal", any, any>;
    };
  };
};
