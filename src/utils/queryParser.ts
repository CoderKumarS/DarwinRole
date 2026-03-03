/**
 * JQL-like Query Parser for Mongoose
 * Supports:
 * - Field mapping (e.g., project_name -> name)
 * - Basic operators: =, ~, >, <, >=, <=, IN
 * - Logical operators: AND, OR
 * - Parentheses for grouping
 * - String/Number literals
 */

export interface QueryAST {
    type: 'LOGICAL';
    operator: 'AND' | 'OR';
    left: QueryAST | QueryLeaf;
    right: QueryAST | QueryLeaf;
}

export interface QueryLeaf {
    type: 'CONDITION';
    field: string;
    operator: string;
    value: any;
}

const FIELD_MAP: Record<string, string> = {
    'project_name': 'name',
    'team_name': 'teamNames', // This will be an array of team names in aggregation
    'team_type': 'teamTypes',
    'team_status': 'allTeamStatuses',
    'team_member': 'allMemberNames',
    'status': 'status',
    'complexity': 'complexityLevel',
    'budget': 'budget',
    'duration': 'duration',
    'skills': 'allSkills',
    'teams_count': 'teamsCount'
};

const OPERATOR_MAP: Record<string, string> = {
    '=': '$eq',
    ':': '$regex',
    '>': '$gt',
    '<': '$lt',
    '>=': '$gte',
    '<=': '$lte',
    'IN': '$in'
};

export class QueryParser {
    private tokens: string[] = [];
    private current = 0;

    constructor(query: string) {
        this.tokenize(query);
    }

    private tokenize(query: string) {
        // Simple tokenizer for JQL-like syntax
        // Matches words, quoted strings, brackets, and operators
        const regex = /("[^"]*"|'[^']*'|\[[^\]]*\]|[a-zA-Z0-9_.]+|[><=:]+|AND|OR|\(|\))/gi;
        this.tokens = query.match(regex) || [];
    }

    public parse(): any {
        if (this.tokens.length === 0) return {};
        const ast = this.parseExpression();
        return this.convertToMongoose(ast);
    }

    private parseExpression(): any {
        let left = this.parseTerm();

        while (this.match('OR')) {
            const operator = 'OR';
            const right = this.parseTerm();
            left = { type: 'LOGICAL', operator, left, right };
        }

        return left;
    }

    private parseTerm(): any {
        let left = this.parseFactor();

        while (this.match('AND')) {
            const operator = 'AND';
            const right = this.parseFactor();
            left = { type: 'LOGICAL', operator, left, right };
        }

        return left;
    }

    private parseFactor(): any {
        if (this.match('(')) {
            const expr = this.parseExpression();
            this.consume(')', 'Expect ")" after expression');
            return expr;
        }

        return this.parseCondition();
    }

    private parseCondition(): QueryLeaf {
        const fieldToken = this.advance();
        const field = FIELD_MAP[fieldToken.toLowerCase()] || fieldToken;

        const operatorToken = this.advance();
        const operator = OPERATOR_MAP[operatorToken.toUpperCase()] || operatorToken;

        let value: any;
        const valueToken = this.advance();

        if (valueToken.startsWith('[') && valueToken.endsWith(']')) {
            // Parse array: ["a", "b"]
            value = JSON.parse(valueToken.replace(/'/g, '"'));
            if (Array.isArray(value)) {
                value = value.map(v => this.normalizeValue(field, v));
            }
        } else if (valueToken.startsWith('"') || valueToken.startsWith("'")) {
            value = valueToken.substring(1, valueToken.length - 1);
            value = this.normalizeValue(field, value);
        } else if (!isNaN(Number(valueToken))) {
            value = Number(valueToken);
        } else {
            value = valueToken;
            value = this.normalizeValue(field, value);
        }

        return { type: 'CONDITION', field, operator, value };
    }

    private normalizeValue(field: string, value: any): any {
        if (typeof value === 'string') {
            const clean = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

            // Map for status normalization
            const statusMap: Record<string, string> = {
                'DRAFT': 'DRAFT',
                'TEAMFORMING': 'TEAM_FORMING',
                'TEAM_FORMING': 'TEAM_FORMING',
                'ACTIVE': 'ACTIVE',
                'COMPLETED': 'COMPLETED',
                'INVITATIONSSENT': 'INVITATIONS_SENT',
                'INVITATIONS_SENT': 'INVITATIONS_SENT',
                'INVITATIONSENT': 'INVITATIONS_SENT',
                'INVITATION_SENT': 'INVITATIONS_SENT',
                'WAITING': 'WAITING',
                'CONFIRMED': 'CONFIRMED',
                'FINALIZED': 'FINALIZED',
                'FAILED': 'FAILED'
            };

            const complexityMap: Record<string, string> = {
                'LOW': 'LOW',
                'MEDIUM': 'MEDIUM',
                'HIGH': 'HIGH',
                'DRAFT': 'DRAFT'
            };

            const teamTypeMap: Record<string, string> = {
                'TECHNICAL': 'TECHNICAL',
                'PRESENTATION': 'PRESENTATION',
                'GENERAL': 'GENERAL'
            };

            if (field === 'status' || field === 'allTeamStatuses' || field === 'teamStatus') {
                const cleaned = clean(value);
                return statusMap[cleaned] || value;
            }
            if (field === 'complexityLevel') {
                const cleaned = clean(value);
                return complexityMap[cleaned] || value;
            }
            if (field === 'teamTypes') {
                const cleaned = clean(value);
                // Also check status map in case user meant team status
                return teamTypeMap[cleaned] || statusMap[cleaned] || value;
            }
        }
        return value;
    }

    private convertToMongoose(ast: any): any {
        if (ast.type === 'LOGICAL') {
            const mongoOp = ast.operator === 'OR' ? '$or' : '$and';
            return { [mongoOp]: [this.convertToMongoose(ast.left), this.convertToMongoose(ast.right)] };
        }

        const { field, operator, value } = ast;

        // Intelligent routing for duration
        let targetField = field;
        if (field === 'duration') {
            if (['$gt', '$lt', '$gte', '$lte'].includes(operator) || typeof value === 'number') {
                targetField = 'durationValue';
            }
        }

        if (operator === '$regex') {
            return { [targetField]: { $regex: value, $options: 'i' } };
        }

        // Make $eq case-insensitive for strings
        if (operator === '$eq' && typeof value === 'string') {
            // Check if it's an enum field we already normalized
            const enumFields = ['status', 'complexityLevel', 'teamTypes', 'allTeamStatuses', 'teamStatus'];
            if (enumFields.includes(targetField)) {
                // Special case for teamTypes: if normalized value is a status, check allTeamStatuses instead
                const statusValues = ['DRAFT', 'INVITATIONS_SENT', 'WAITING', 'CONFIRMED', 'FINALIZED', 'FAILED', 'ACTIVE', 'COMPLETED', 'TEAM_FORMING'];
                if (targetField === 'teamTypes' && statusValues.includes(value)) {
                    return { allTeamStatuses: { [operator]: value } };
                }
                return { [targetField]: { [operator]: value } };
            }
            // Otherwise use case-insensitive exact match
            return { [targetField]: { $regex: `^${this.escapeRegex(value)}$`, $options: 'i' } };
        }

        return { [targetField]: { [operator]: value } };
    }

    private escapeRegex(string: string): string {
        return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    // Helper methods
    private match(type: string): boolean {
        const p = this.peek();
        if (p && p.toUpperCase() === type) {
            this.advance();
            return true;
        }
        return false;
    }

    private consume(type: string, message: string) {
        if (this.peek() === type) return this.advance();
        throw new Error(message);
    }

    private advance(): string {
        if (!this.isAtEnd()) this.current++;
        return this.tokens[this.current - 1] || "";
    }

    private peek(): string | undefined {
        return this.tokens[this.current];
    }

    private isAtEnd(): boolean {
        return this.current >= this.tokens.length;
    }
}
