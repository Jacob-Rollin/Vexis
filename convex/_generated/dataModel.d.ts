/* eslint-disable */
/**
 * PLACEHOLDER — run `npx convex dev` to regenerate from schema.ts.
 * @module
 */
import type { GenericId } from "convex/values";

export type TableNames = "users" | "profiles";
export type Id<TableName extends TableNames | string> = GenericId<TableName>;

export type UsersDoc = {
  _id: Id<"users">;
  _creationTime: number;
};

export type ProfilesDoc = {
  _id: Id<"profiles">;
  _creationTime: number;
  userId: Id<"users">;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  status: "online" | "in_game" | "offline";
  current_game_title: string | null;
  current_console: string | null;
  ra_username: string | null;
  ra_api_key?: string | null;
  is_pro: boolean;
  vx_score: number;
  sync_level: number;
  pinned_medals: string[];
  banner_theme: string;
  favorite_system: string | null;
  is_founder: boolean;
  avatar_frame: string | null;
  play_streak_days: number;
  last_active_date: string | null;
  signature_game_title: string | null;
  signature_game_cover: string | null;
};

export type Doc<TableName extends TableNames> = TableName extends "users"
  ? UsersDoc
  : TableName extends "profiles"
    ? ProfilesDoc
    : never;

export type DataModel = {
  users: {
    document: UsersDoc;
    fieldPaths: string;
    indexes: Record<string, any>;
    searchIndexes: Record<string, any>;
    vectorIndexes: Record<string, any>;
  };
  profiles: {
    document: ProfilesDoc;
    fieldPaths: string;
    indexes: Record<string, any>;
    searchIndexes: Record<string, any>;
    vectorIndexes: Record<string, any>;
  };
};
