import { initialOAuth2Posts } from "./oauth2-lab.data.js";

export const authorizationCodes = new Map();
export const accessTokens = new Map();

export let oauth2Posts = structuredClone(initialOAuth2Posts);

export function addOAuth2Post(post) {
  oauth2Posts.push(post);
}

export function resetOAuth2Lab() {
  authorizationCodes.clear();
  accessTokens.clear();
  oauth2Posts = structuredClone(initialOAuth2Posts);
}
