// This small dataset belongs only to the OAuth 2.0 lab.
// Restarting the server restores these original users and posts.
export const oauth2Users = [
  { id: 1, username: "alice", password: "Alice123!", name: "Alice" },
  { id: 2, username: "bob", password: "Bob123!", name: "Bob" },
];

export const oauth2Clients = [
  {
    clientId: "postman-client",
    redirectUris: ["http://localhost:3000/oauth2/callback"],
  },
];

export const allowedOAuth2Scopes = [
  "posts:read",
  "posts:create",
  "posts:update",
];

export const initialOAuth2Posts = [
  { id: 1, userId: 1, title: "Alice's first post", body: "Hello from Alice." },
  { id: 2, userId: 2, title: "Bob's first post", body: "Hello from Bob." },
];
