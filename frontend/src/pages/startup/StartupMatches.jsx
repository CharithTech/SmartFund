import MatchesPage from "../../components/matches/MatchesPage";

export default function StartupMatches() {
  return (
    <MatchesPage
      endpoint="/api/startups/matches"
      candidateType="investor"
      profilePath="/startup/profile"
      role="startup"
    />
  );
}
