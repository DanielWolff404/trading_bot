import { NextResponse } from "next/server";

// The dashboard's learning endpoint applies the approved-rule and market-data
// sharing checks before any Grok request. Legacy quote-only requests hold.
export async function POST() {
  return NextResponse.json({
    message: "Use AI Analysis with an approved strategy and current IBKR candles.",
    analysis: {
      action: "HOLD",
      matchedConditions: [],
      missingConditions: ["Approved strategy and market snapshot required"],
      riskAssessment: "A verified candidate could not be established.",
      explanation: "Submit strategy analysis through the learning endpoint.",
      sourceReferences: [],
      invalidationConditions: [],
    },
    endpoint: "/api/learning",
  }, { status: 422 });
}
