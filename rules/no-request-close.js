const LISTEN = new Set(["on", "once", "addListener", "prependListener", "prependOnceListener"]);
const REQUEST = new Set(["req", "request"]);
const BODY = new Set(["data", "end", "readable"]);
const WRAPPERS = new Set(["AwaitExpression", "TSAsExpression", "TSNonNullExpression", "TSSatisfiesExpression"]);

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
                if (listensFor(node) !== "close") {
                    return;
                }
                const root = rootOf(node);
                if (root?.type !== "Identifier" || !REQUEST.has(root.name)) {
                    return;
                }
                const variable = variableOf(context.sourceCode.getScope(root), root.name);
                if (variable && (isSentHere(variable) || readsBody(variable))) {
                    return;
                }
                context.report({ node: node, messageId: "requestClose", data: { docs: docs } });
            },
        };
    },
};

// The event a `x.on("event", ...)` call names, or undefined for any other call.
function listensFor(node) {
    const callee = node.callee;
    if (callee.type !== "MemberExpression" || callee.computed || !LISTEN.has(callee.property.name)) {
        return undefined;
    }
    const [event] = node.arguments;
    return event?.type === "Literal" ? event.value : undefined;
}

// What a chain of listeners hangs on: `req` for `req.on("error", log).on("close", stop)`, and for Fastify's
// `request.raw.on(...)`, whose wrapper emits nothing itself.
function rootOf(node) {
    let at = node;
    while (at.type === "CallExpression" && listensFor(at) !== undefined) {
        at = unwrap(at.callee.object);
    }
    if (at.type === "MemberExpression" && !at.computed && at.property.name === "raw") {
        at = unwrap(at.object);
    }
    return at;
}

function variableOf(scope, name) {
    for (let s = scope; s; s = s.upper) {
        if (s.set.has(name)) {
            return s.set.get(name);
        }
    }
    return undefined;
}

// `const req = http.request(...)` is a request this code sends, whose close does say the exchange is over.
function isSentHere(variable) {
    return variable.defs.some((def) => {
        const type = def.name.typeAnnotation?.typeAnnotation?.typeName;
        if ((type?.right?.name ?? type?.name) === "ClientRequest") {
            return true;
        }
        return def.type === "Variable" && def.node.id.type === "Identifier"
            && (!def.node.init || comesFromCall(def.node.init));
    });
}

function comesFromCall(init) {
    const made = unwrap(init);
    if (made.type === "ConditionalExpression") {
        return comesFromCall(made.consequent) || comesFromCall(made.alternate);
    }
    if (made.type === "LogicalExpression") {
        return comesFromCall(made.left) || comesFromCall(made.right);
    }
    return made.type === "CallExpression" || made.type === "NewExpression";
}

// Code that takes the body in itself listens for close to notice an upload cut off.
function readsBody(variable) {
    return variable.references.some((ref) => {
        let at = ref.identifier;
        while (at.parent.type === "MemberExpression" && at.parent.object === at && at.parent.parent.type === "CallExpression") {
            at = at.parent.parent;
            if (BODY.has(listensFor(at))) {
                return true;
            }
        }
        return false;
    });
}

function unwrap(node) {
    let at = node;
    while (WRAPPERS.has(at.type)) {
        at = at.argument ?? at.expression;
    }
    return at;
}
