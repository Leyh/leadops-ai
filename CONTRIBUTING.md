# Contributing

LeadOps AI uses Node.js 24 and the built-in SQLite module. The local demo and tests have no package dependencies or API credentials.

1. Fork and clone the repository.
2. Run `npm test` from the repository root.
3. Run `npm run demo` and open the [local demo](http://127.0.0.1:8791/demo).
4. Open a pull request. Describe the change, how you tested it, and any setup changes a reviewer should know about. Include screenshots for visual changes.

Use synthetic fixtures in issues, tests, screenshots, and workflow exports. Keep account identifiers, customer data, credential bindings, secrets, and local database files out of contributions. For n8n changes, export the workflow and confirm a new user can import it and select their own credentials.

If you find a vulnerability, follow the [security reporting instructions](SECURITY.md).
