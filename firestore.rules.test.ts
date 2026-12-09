import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');

test('firestore.rules includes global default-deny catch-all and owner isolation', () => {
  const content = fs.readFileSync(rulesPath, 'utf8');
  assert.ok(content.includes("rules_version = '2';"));
  assert.ok(content.includes('match /{document=**}'));
  assert.ok(content.includes('allow read, write: if false;'));
  assert.ok(content.includes('request.auth.token.email_verified == true'));
  assert.ok(content.includes('existing().ownerId == request.auth.uid'));
  assert.ok(content.includes('isValidId('));
  assert.ok(content.includes('affectedKeys().hasOnly('));
  assert.ok(content.includes('request.time'));
  assert.ok(content.includes('get(/databases/$(database)/documents/users/$(userId)/resumes/$(resumeId))'));
});

test('Dirty Dozen security invariants are explicitly enforced in firestore.rules', () => {
  const content = fs.readFileSync(rulesPath, 'utf8');
  const dirtyDozenChecks = [
    { name: 'Unauthenticated denial', needle: 'request.auth != null' },
    { name: 'Verified email enforcement', needle: 'email_verified == true' },
    { name: 'Owner UID check', needle: 'request.auth.uid == userId' },
    { name: 'Strict key allowlist on resume', needle: 'data.keys().hasOnly([' },
    { name: 'Immutable ownerId on update', needle: 'incoming().ownerId == existing().ownerId' },
    { name: 'Immutable createdAt on update', needle: 'incoming().createdAt == existing().createdAt' },
    { name: 'Server timestamp enforcement', needle: 'incoming().updatedAt == request.time' },
    { name: 'Regex ID poisoning guard', needle: "^[a-zA-Z0-9_\\\\-]+$" },
    { name: 'Master gate parent existence check', needle: 'exists(/databases/$(database)/documents/users/$(userId)/resumes/$(resumeId))' },
    { name: 'Immutable version snapshots', needle: 'allow update: if false;' },
    { name: 'Application status enum guard', needle: "['Saved', 'Applied', 'Shortlisted', 'Interview', 'Offered', 'Rejected']" },
    { name: 'Scoped list query enforcement', needle: 'allow list: if isOwner(userId) && existing().ownerId == request.auth.uid;' },
  ];

  for (const check of dirtyDozenChecks) {
    assert.ok(content.includes(check.needle), `Missing security guard for: ${check.name}`);
  }
});
