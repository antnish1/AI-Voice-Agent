/** Deterministic evidence check: a mention of previous cancellation is NOT permission to cancel. */
export function explicitCancellation(s:string):boolean{
 if(s.length<5||s.length>300)return false;
 const text=s.trim().toLowerCase();
 // Statements about already-cancelled bookings, negated requests and questions
 // need a fresh status lookup, not an appointment update.
 if(/(?:मत|don't|do not|not\s+cancel|already|पहले\s*ही|पहले\s+से|अभी\s*तो\s*कैंस|कैंस[िेै]?ल\s+कर\s*(?:दिया|दी|चुका)(?=\s|$|[,.।])|cancel(?:led|ed)\s+(?:it|already)|did\s+you\s+cancel)/i.test(text))return false;
 return /(?:\b(?:please\s+)?cancel\s+(?:it|this|my|the|booking|appointment)|\bcancel\s+kar\s+do\b|\bcancel\s+karo\b|कैंस[िेै]?ल(?:\s*(?:ही|भी))?\s*(?:कर\s*दो|कर\s*दीजिए|कर\s*दें|करो|कीजिए)|कैंसल(?:\s*(?:ही|भी))?\s*(?:कर\s*दो|कर\s*दीजिए|कर\s*दें|करो|कीजिए)|रद्द\s*(?:कर\s*दो|कर\s*दीजिए|कीजिए|करो))/i.test(text);
}
