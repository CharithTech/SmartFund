import MatchesPage from "../../components/matches/MatchesPage";

export default function InvestorMatches() {
  return (
    <MatchesPage
      endpoint="/api/investors/matches"
      candidateType="startup"
      profilePath="/investor/profile"
      role="investor"
    />
  );
}
