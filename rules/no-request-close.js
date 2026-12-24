const LISTEN = new Set(["on", "once", "addListener", "prependListener", "prependOnceListener"]);
const REQUEST = new Set(["req", "request"]);

export default {
    meta: {
        type: "problem",
        docs: {
            description: "A handler learns that the caller left from the response's close, not the request's",
        },
        schema: [
            {
                type: "object",
                properties: { docsUrl: { type: "string" } },
                additionalProperties: false,
            },
        ],
        messages: {
            requestClose:
                "Node closes a request once its body is read, not when the caller leaves, so a handler " +
                "that stops here ends at once on a POST, with no error. Listen on the response: " +
                "`res.on('close', ...)`.{{docs}}",
        },
    },
    create(context) {
        const url = context.options[0]?.docsUrl;
        const docs = url ? ` See ${url}.` : "";
        return {
            CallExpression(node) {
                const callee = node.callee;
                if (callee.type !== "MemberExpression" || callee.computed || !LISTEN.has(callee.property.name)) {
                    return;
                }
                const [event] = node.arguments;
                if (event?.type !== "Literal" || event.value !== "close") {
                    return;
                }
                if (callee.object.type !== "Identifier" || !REQUEST.has(callee.object.name)) {
                    return;
                }
                if (isMadeHere(context.sourceCode.getScope(node), callee.object.name)) {
                    return;
                }
                context.report({ node: node, messageId: "requestClose", data: { docs: docs } });
            },
        };
    },
};

// `const req = http.request(...)` is a request this code sends, whose close does say the exchange is over.
function isMadeHere(scope, name) {
    for (let s = scope; s; s = s.upper) {
        const variable = s.set.get(name);
        if (variable) {
            return variable.defs.some((def) => {
                return def.type === "Variable" && def.node.id.type === "Identifier"
                    && (!def.node.init || def.node.init.type === "CallExpression");
            });
        }
    }
    return false;
}
