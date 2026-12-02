package in.bushansirgur.resumebuilderapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.bushansirgur.resumebuilderapi.document.AnalysisCache;
import in.bushansirgur.resumebuilderapi.document.JobAnalysisHistory;
import in.bushansirgur.resumebuilderapi.document.Resume;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.dto.SaveJobAnalysisHistoryRequest;
import in.bushansirgur.resumebuilderapi.exception.ExternalServiceException;
import in.bushansirgur.resumebuilderapi.repository.AnalysisCacheRepository;
import in.bushansirgur.resumebuilderapi.repository.JobAnalysisHistoryRepository;
import in.bushansirgur.resumebuilderapi.repository.ResumeRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class JobAnalysisHistoryService {

    private static final String SCHEMA_VERSION = "3";
    private final JobAnalysisHistoryRepository historyRepository;
    private final AnalysisCacheRepository cacheRepository;
    private final ResumeRepository resumeRepository;
    private final AuthService authService;
    private final GeminiAiService geminiAiService;
    private final MongoTemplate mongoTemplate;
    private final ObjectMapper objectMapper;

    @Value("${gemini.model:gemini-3.1-flash-lite}")
    private String geminiModel;

    public JobAnalysisHistory save(String resumeId, Object principal, SaveJobAnalysisHistoryRequest request) {
        String userId = authService.getProfile(principal).getId();
        Resume resume = findOwnedResume(userId, resumeId);
        if (!geminiAiService.isAnalysisCacheKeyValid(
                userId, resumeId, resume, request.getJobDescription(),
                request.getJobTitle(), request.getCompanyName(), request.getCacheKey())) {
            throw new ExternalServiceException(
                    "The saved analysis does not match the current resume and job details.");
        }
        String sourceId = request.getCacheKey() + ":"
                + (request.getRegenerationId() == null || request.getRegenerationId().isBlank()
                ? "initial" : request.getRegenerationId());
        Optional<JobAnalysisHistory> existing = historyRepository.findByUserIdAndSourceId(userId, sourceId);
        if (existing.isPresent()) {
            return existing.get();
        }
        AnalysisCache cache = cacheRepository
                .findByCacheKeyAndUserIdAndResumeIdAndExpiresAtAfter(
                        request.getCacheKey(), userId, resumeId, Instant.now())
                .orElseThrow(() -> new ExternalServiceException(
                        "The completed analysis could not be verified. Re-run the analysis and try again."));
        for (String section : List.of(
                "REQUIREMENTS", "SKILL_EVIDENCE", "CANDIDATE_ANALYSIS", "RECOMMENDATIONS")) {
            Map<String, Object> stage = cache.getCompletedSections().get(section);
            if (stage == null || stage.isEmpty()) {
                throw new ExternalServiceException(
                        "Only a complete four-stage AI analysis can be saved to history.");
            }
        }
        if (!SCHEMA_VERSION.equals(cache.getSchemaVersion())
                || !geminiModel.equals(cache.getModelId())) {
            throw new ExternalServiceException(
                    "The completed analysis uses an outdated model or analyzer version. Re-run the analysis.");
        }

        JsonNode analysis = objectMapper.valueToTree(request.getAnalysis());
        validateAnalysis(analysis, cache, resume);
        JsonNode sections = analysis.path("sections");
        ((ObjectNode) sections.path("technicalSkills")).put(
                "score", calculateTechnicalScore(analysis, cache, resume));
        ((ObjectNode) sections.path("projects")).put(
                "score", calculateProjectScore(analysis, resume));
        ((ObjectNode) sections.path("workExperience")).put(
                "score", calculateWorkExperienceScore(analysis, resume));
        ((ObjectNode) sections.path("education")).put(
                "score", calculateEducationScore(analysis, cache, resume));
        Integer overallScore = calculateOverall(analysis);
        ((ObjectNode) analysis).put("overallScore", overallScore);
        refreshEligibility(analysis, cache, resume);

        JobAnalysisHistory history = JobAnalysisHistory.builder()
                .userId(userId)
                .resumeId(resumeId)
                .resumeTitle(resume.getTitle())
                .resumeContentFingerprint(fingerprint(resume))
                .sourceId(sourceId)
                .companyName(safe(request.getCompanyName()))
                .jobTitle(safe(request.getJobTitle()))
                .jobDescription(request.getJobDescription())
                .overallScore(overallScore)
                .technicalSkillsScore(nullableScore(analysis, "technicalSkills"))
                .projectRelevanceScore(nullableScore(analysis, "projects"))
                .workExperienceScore(nullableScore(analysis, "workExperience"))
                .educationCompatibilityScore(nullableScore(analysis, "education"))
                .eligibilityStatus(analysis.path("eligibilityStatus").asText())
                .analysis(objectMapper.convertValue(
                        analysis, new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() { }))
                .geminiModelId(cache.getModelId() == null ? geminiModel : cache.getModelId())
                .analyzerSchemaVersion(cache.getSchemaVersion() == null ? SCHEMA_VERSION : cache.getSchemaVersion())
                .createdAt(cache.getGeneratedAt() == null ? Instant.now() : cache.getGeneratedAt())
                .build();
        try {
            return historyRepository.save(history);
        } catch (org.springframework.dao.DuplicateKeyException ex) {
            return historyRepository.findByUserIdAndSourceId(userId, sourceId).orElseThrow(() -> ex);
        }
    }

    public Map<String, Object> list(
            Object principal,
            int page,
            int size,
            String search,
            String resumeId,
            String eligibility,
            Integer minScore,
            Integer maxScore,
            String sortBy) {
        String userId = authService.getProfile(principal).getId();
        List<Criteria> filters = new ArrayList<>();
        filters.add(Criteria.where("userId").is(userId));
        if (search != null && !search.isBlank()) {
            String expression = ".*" + java.util.regex.Pattern.quote(search.trim()) + ".*";
            filters.add(new Criteria().orOperator(
                    Criteria.where("companyName").regex(expression, "i"),
                    Criteria.where("jobTitle").regex(expression, "i")));
        }
        if (resumeId != null && !resumeId.isBlank()) {
            filters.add(Criteria.where("resumeId").is(resumeId));
        }
        if (eligibility != null && !eligibility.isBlank()) {
            filters.add(Criteria.where("eligibilityStatus").is(eligibility));
        }
        if (minScore != null || maxScore != null) {
            Criteria score = Criteria.where("overallScore");
            if (minScore != null) score.gte(minScore);
            if (maxScore != null) score.lte(maxScore);
            filters.add(score);
        }
        Query query = new Query(new Criteria().andOperator(filters));
        long total = mongoTemplate.count(query, JobAnalysisHistory.class);
        String sortField = switch (safe(sortBy)) {
            case "oldest" -> "createdAt";
            case "highest" -> "overallScore";
            case "lowest" -> "overallScore";
            default -> "createdAt";
        };
        Sort.Direction direction = "oldest".equals(sortBy) || "lowest".equals(sortBy)
                ? Sort.Direction.ASC : Sort.Direction.DESC;
        query.with(PageRequest.of(Math.max(0, page), Math.max(1, Math.min(size, 50))))
                .with(Sort.by(direction, sortField));
        return Map.of(
                "items", mongoTemplate.find(query, JobAnalysisHistory.class),
                "page", Math.max(0, page),
                "size", Math.max(1, Math.min(size, 50)),
                "total", total,
                "totalPages", total == 0 ? 0 : (int) Math.ceil((double) total / Math.max(1, Math.min(size, 50))));
    }

    public JobAnalysisHistory get(Object principal, String analysisId) {
        String userId = authService.getProfile(principal).getId();
        JobAnalysisHistory history = historyRepository.findByUserIdAndId(userId, analysisId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Analysis history not found"));
        boolean resumeChanged = resumeRepository.findByUserIdAndId(userId, history.getResumeId())
                .map(resume -> !fingerprint(resume).equals(history.getResumeContentFingerprint()))
                .orElse(true);
        history.getAnalysis().put("resumeChanged", resumeChanged);
        return history;
    }

    public void delete(Object principal, String analysisId) {
        String userId = authService.getProfile(principal).getId();
        JobAnalysisHistory history = historyRepository.findByUserIdAndId(userId, analysisId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Analysis history not found"));
        historyRepository.delete(history);
    }

    public Map<String, Object> stats(Object principal) {
        String userId = authService.getProfile(principal).getId();
        Query query = Query.query(Criteria.where("userId").is(userId));
        query.fields().include("overallScore").include("eligibilityStatus").include("analysis");
        List<JobAnalysisHistory> records = mongoTemplate.find(query, JobAnalysisHistory.class);
        List<Integer> scores = records.stream().map(JobAnalysisHistory::getOverallScore)
                .filter(java.util.Objects::nonNull).toList();
        Map<String, Integer> missingSkills = new LinkedHashMap<>();
        for (JobAnalysisHistory history : records) {
            JsonNode requirements = objectMapper.valueToTree(history.getAnalysis()).path("requirements");
            if (requirements.isArray()) {
                requirements.forEach(item -> {
                    if ("Missing".equals(item.path("status").asText())) {
                        missingSkills.merge(item.path("name").asText(), 1, Integer::sum);
                    }
                });
            }
        }
        List<Map.Entry<String, Integer>> topMissing = missingSkills.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed()).limit(5).toList();
        return Map.of(
                "totalAnalyzed", records.size(),
                "averageScore", scores.isEmpty() ? 0 : (int) Math.round(scores.stream().mapToInt(Integer::intValue).average().orElse(0)),
                "highestScore", scores.stream().mapToInt(Integer::intValue).max().orElse(0),
                "eligibleJobs", records.stream().filter(item -> item.getEligibilityStatus() != null
                        && (item.getEligibilityStatus().startsWith("Eligible based on stated")
                        || item.getEligibilityStatus().startsWith("No confirmed"))).count(),
                "mostMissingSkills", topMissing.stream().map(entry -> Map.of(
                        "skill", entry.getKey(), "count", entry.getValue())).toList());
    }

    public void deleteByResume(String userId, String resumeId) {
        historyRepository.deleteByUserIdAndResumeId(userId, resumeId);
    }

    private void validateAnalysis(JsonNode analysis, AnalysisCache cache, Resume resume) {
        if (!"AI-enhanced".equals(analysis.path("source").asText())
                || !analysis.path("completedSections").isArray()
                || analysis.path("completedSections").size() != 4
                || !analysis.path("sections").isObject()
                || !analysis.path("sections").path("technicalSkills").isObject()
                || !analysis.path("sections").path("projects").isObject()
                || !analysis.path("sections").path("workExperience").isObject()
                || !analysis.path("sections").path("education").isObject()
                || !analysis.path("jobProfile").isObject()
                || !analysis.path("requirements").isArray()
                || !analysis.path("recommendations").isArray()
                || !analysis.path("roadmap").isObject()
                || !analysis.path("eligibilityConditions").isArray()
                || !analysis.path("eligibilityStatus").isTextual()) {
            throw new ExternalServiceException("The generated analysis is incomplete and cannot be saved.");
        }
        for (String section : List.of(
                "REQUIREMENTS", "SKILL_EVIDENCE", "CANDIDATE_ANALYSIS", "RECOMMENDATIONS")) {
            boolean included = false;
            for (JsonNode completed : analysis.path("completedSections")) {
                if (section.equals(completed.asText())) included = true;
            }
            if (!included) throw new ExternalServiceException("The generated analysis is incomplete.");
        }
        JsonNode extractedRequirements = objectMapper.valueToTree(
                cache.getCompletedSections().get("REQUIREMENTS")).path("requirements");
        if (!extractedRequirements.isArray()
                || extractedRequirements.size() != analysis.path("requirements").size()) {
            throw new ExternalServiceException("Analysis integrity check failed for the skill breakdown.");
        }
        List<String> verifiedNames = new ArrayList<>();
        extractedRequirements.forEach(item -> verifiedNames.add(item.path("name").asText()));
        List<String> submittedNames = new ArrayList<>();
        for (JsonNode requirement : analysis.path("requirements")) {
            String requirementName = requirement.path("name").asText();
            if (requirementName.isBlank() || submittedNames.contains(requirementName)
                    || !verifiedNames.contains(requirementName)) {
                throw new ExternalServiceException("Analysis integrity check failed for the skill breakdown.");
            }
            submittedNames.add(requirementName);
            JsonNode source = findByName(extractedRequirements, requirementName);
            if (!source.path("category").asText().equals(requirement.path("category").asText())
                    || !source.path("classification").asText().equals(requirement.path("classification").asText())
                    || !source.path("alternativeGroup").asText().equals(requirement.path("alternativeGroup").asText())) {
                throw new ExternalServiceException("Analysis integrity check failed for requirement details.");
            }
            ((ObjectNode) requirement).put(
                    "isTechnical",
                    !requirement.path("category").asText().matches(
                            "(?is).*(soft|communication|interpersonal|education|degree|experience|eligibility).*"));
            String status = requirement.path("status").asText();
            if (!List.of("Matched", "Partial Match", "Missing", "Insufficient Evidence").contains(status)) {
                throw new ExternalServiceException("Analysis contains an invalid requirement status.");
            }
            for (JsonNode evidence : requirement.path("evidence")) {
                String quote = evidence.path("text").asText();
                if (!quote.isBlank() && !resumeContains(resume, quote)) {
                    throw new ExternalServiceException("Analysis integrity check failed for resume evidence.");
                }
            }
            JsonNode cachedJobProfile = objectMapper.valueToTree(
                    cache.getCompletedSections().get("REQUIREMENTS")).path("jobProfile");
            if (!cachedJobProfile.path("title").asText().equals(
                    analysis.path("jobProfile").path("title").asText())
                    || !cachedJobProfile.path("experienceRequirement").asText().equals(
                    analysis.path("jobProfile").path("experienceRequirement").asText())) {
                throw new ExternalServiceException("Analysis integrity check failed for the role profile.");
            }
        }
        if (!reportRequirementsMatchCachedStages(analysis, cache)) {
            throw new ExternalServiceException("Analysis integrity check failed for AI-generated sections.");
        }
        if (!analysis.path("eligibilityAssessment").path("requirements").isArray()) {
            throw new ExternalServiceException("Analysis is missing its deterministic eligibility assessment.");
        }
        calculateOverall(analysis);
    }

    private boolean reportRequirementsMatchCachedStages(JsonNode analysis, AnalysisCache cache) {
        JsonNode aiRecommendations = objectMapper.valueToTree(
                cache.getCompletedSections().get("RECOMMENDATIONS")).path("recommendations");
        JsonNode reportRecommendations = analysis.path("recommendations");
        if (aiRecommendations.size() != reportRecommendations.size()) return false;
        for (int index = 0; index < aiRecommendations.size(); index++) {
            if (!aiRecommendations.get(index).path("skillName").asText()
                    .equals(reportRecommendations.get(index).path("skillName").asText())) return false;
        }
        return true;
    }

    private boolean resumeContains(Resume resume, String quote) {
        JsonNode tree = objectMapper.valueToTree(resume);
        return tree.toString().toLowerCase(Locale.ROOT).contains(quote.toLowerCase(Locale.ROOT));
    }

    private Integer calculateTechnicalScore(JsonNode analysis, AnalysisCache cache, Resume resume) {
        JsonNode sourceEvidence = objectMapper.valueToTree(
                cache.getCompletedSections().get("SKILL_EVIDENCE")).path("skillEvidence");
        Map<String, String> resumeQuotes = new LinkedHashMap<>();
        sourceEvidence.forEach(item -> resumeQuotes.put(
                item.path("name").asText().toLowerCase(Locale.ROOT),
                item.path("resumeEvidence").asText()));
        boolean hasEvidence = !safe(resume.getSkills()).isEmpty()
                || !safe(resume.getProjects()).isEmpty()
                || !safe(resume.getWorkExperience()).isEmpty()
                || !safe(resume.getCertifications()).isEmpty();
        Map<String, Double> grouped = new LinkedHashMap<>();
        Map<String, Integer> weights = new LinkedHashMap<>();
        for (JsonNode requirement : analysis.path("requirements")) {
            if (!requirement.path("isTechnical").asBoolean()) continue;
            String name = requirement.path("name").asText();
            String status = requirement.path("status").asText();
            String evidenceQuote = resumeQuotes.getOrDefault(name.toLowerCase(Locale.ROOT), "");
            if (containsPhrase(resume, name)) status = "Matched";
            else if (!evidenceQuote.isBlank() && resumeContains(resume, evidenceQuote)) status = "Partial Match";
            else status = hasEvidence ? "Missing" : "Insufficient Evidence";
            ((ObjectNode) requirement).put("status", status);
            if ("Insufficient Evidence".equals(status)) continue;
            double value = "Matched".equals(status) ? 1 : "Partial Match".equals(status) ? 0.5 : 0;
            String groupName = requirement.path("alternativeGroup").asText();
            String group = groupName.isBlank() ? "requirement:" + name : "alternative:" + groupName.toLowerCase(Locale.ROOT);
            int weight = "required".equals(requirement.path("classification").asText())
                    ? 3 : "preferred".equals(requirement.path("classification").asText()) ? 1 : 2;
            grouped.merge(group, value, Math::max);
            weights.merge(group, weight, Math::max);
        }
        if (grouped.isEmpty()) return null;
        int denominator = weights.values().stream().mapToInt(Integer::intValue).sum();
        double points = grouped.entrySet().stream()
                .mapToDouble(entry -> entry.getValue() * weights.get(entry.getKey())).sum();
        return (int) Math.round(points / denominator * 100);
    }

    private Integer calculateProjectScore(JsonNode analysis, Resume resume) {
        JsonNode items = analysis.path("sections").path("projects").path("items");
        List<JsonNode> technicalRequirements = new ArrayList<>();
        analysis.path("requirements").forEach(item -> {
            if (item.path("isTechnical").asBoolean()) technicalRequirements.add(item);
        });
        if (technicalRequirements.isEmpty() || safe(resume.getProjects()).isEmpty()) return null;
        if (items.size() != resume.getProjects().size()) {
            throw new ExternalServiceException("Analysis integrity check failed for project details.");
        }
        int total = 0;
        int count = 0;
        for (int index = 0; index < items.size(); index++) {
            JsonNode item = items.get(index);
            Resume.Project project = resume.getProjects().get(index);
            if (!safe(project.getTitle()).equals(item.path("name").asText())) {
                throw new ExternalServiceException("Analysis integrity check failed for project details.");
            }
            String text = safe(project.getTitle()) + " " + safe(project.getDescription());
            if (text.trim().length() < 12) {
                ((ObjectNode) item).putNull("relevance");
                continue;
            }
            Map<String, Boolean> groups = new LinkedHashMap<>();
            for (JsonNode requirement : technicalRequirements) {
                String alt = requirement.path("alternativeGroup").asText();
                String group = alt.isBlank() ? "req:" + requirement.path("name").asText()
                        : "alt:" + alt.toLowerCase(Locale.ROOT);
                groups.merge(group, containsPhrase(text, requirement.path("name").asText()), Boolean::logicalOr);
            }
            int matchedGroups = (int) groups.values().stream().filter(Boolean::booleanValue).count();
            int score = groups.isEmpty() ? 0 : Math.round((float) matchedGroups / groups.size() * 100);
            ((ObjectNode) item).put("relevance", score);
            if (score >= 0) {
                total += score;
                count++;
            }
        }
        return count == 0 ? null : Math.round((float) total / count);
    }

    private Integer calculateWorkExperienceScore(JsonNode analysis, Resume resume) {
        JsonNode experience = analysis.path("sections").path("workExperience");
        String experienceRequirement = analysis.path("jobProfile").path("experienceRequirement").asText();
        boolean requiresProfessionalExperience = experienceRequirement.matches("(?is).*\\b[1-9]\\+?\\s*(?:years?|yrs?)\\b.*")
                && !experienceRequirement.matches("(?is).*(preferred|preferable|nice to have|optional|bonus).*");
        ((ObjectNode) analysis.path("jobProfile")).put(
                "requiresProfessionalExperience", requiresProfessionalExperience);
        if (!requiresProfessionalExperience) {
            ((ObjectNode) experience).put("eligibilityGap", false);
            ((ObjectNode) experience).put("fresherEligible", true);
            return null;
        }
        List<Resume.WorkExperience> professional = safe(resume.getWorkExperience()).stream()
                .filter(item -> "FULL_TIME".equalsIgnoreCase(safe(item.getEmploymentType()))
                        || (safe(item.getEmploymentType()).isBlank()
                        && !((safe(item.getRole()) + " " + safe(item.getCompany()))
                        .matches("(?is).*(intern(ship)?|trainee).*"))))
                .toList();
        if (professional.isEmpty()) {
            ((ObjectNode) experience).put("eligibilityGap", true);
            ((ObjectNode) experience).put("fresherEligible", false);
            return 0;
        }
        ((ObjectNode) experience).put("eligibilityGap", false);
        int technicalRequirements = 0;
        int matchedRequirements = 0;
        for (JsonNode requirement : analysis.path("requirements")) {
            if (!requirement.path("isTechnical").asBoolean()) continue;
            technicalRequirements++;
            String name = requirement.path("name").asText();
            if (professional.stream().anyMatch(item -> containsPhrase(
                    safe(item.getRole()) + " " + safe(item.getCompany()) + " " + safe(item.getDescription()),
                    name))) {
                matchedRequirements++;
            }
        }
        return technicalRequirements == 0 ? null
                : Math.round((float) matchedRequirements / technicalRequirements * 100);
    }

    private Integer calculateEducationScore(JsonNode analysis, AnalysisCache cache, Resume resume) {
        JsonNode requirements = analysis.path("sections").path("education").path("requirements");
        if (requirements.isEmpty()) return null;
        JsonNode sourceRequirements = objectMapper.valueToTree(
                cache.getCompletedSections().get("CANDIDATE_ANALYSIS")).path("educationRequirements");
        if (sourceRequirements.size() != requirements.size()) {
            throw new ExternalServiceException("Analysis integrity check failed for education requirements.");
        }
        String educationText = safe(resume.getEducation()).stream()
                .map(item -> safe(item.getDegree()) + " " + safe(item.getInstitution()))
                .reduce("", (first, second) -> first + " " + second);
        if (educationText.isBlank()) return null;
        int assessed = 0;
        int matched = 0;
        for (int index = 0; index < requirements.size(); index++) {
            JsonNode requirement = requirements.get(index);
            JsonNode source = sourceRequirements.get(index);
            if (!source.path("requirement").asText().equals(requirement.path("requirement").asText())) {
                throw new ExternalServiceException("Analysis integrity check failed for education requirements.");
            }
            String evidence = source.path("candidateEvidence").asText();
            String status = "Insufficient Evidence";
            if (!educationText.isBlank() && !evidence.isBlank() && containsPhrase(educationText, evidence)) {
                if ("Met".equalsIgnoreCase(source.path("assessment").asText())) status = "Matched";
                if ("Not met".equalsIgnoreCase(source.path("assessment").asText())) status = "Missing";
            }
            ((ObjectNode) requirement).put("status", status);
            ((ObjectNode) requirement).put("evidence",
                    "Matched".equals(status) || "Missing".equals(status) ? evidence : "");
            if ("Insufficient Evidence".equals(status)) continue;
            assessed++;
            if ("Matched".equals(status)) matched++;
        }
        return assessed == 0 ? null : Math.round((float) matched / assessed * 100);
    }

    private JsonNode findByName(JsonNode items, String name) {
        for (JsonNode item : items) {
            if (name.equals(item.path("name").asText())) return item;
        }
        return objectMapper.createObjectNode();
    }

    private boolean containsPhrase(Resume resume, String phrase) {
        JsonNode tree = objectMapper.valueToTree(resume);
        return containsPhrase(tree.toString(), phrase);
    }

    private void refreshEligibility(JsonNode analysis, AnalysisCache cache, Resume resume) {
        JsonNode assessment = analysis.path("eligibilityAssessment");
        if (assessment.isObject() && assessment.path("requirements").isArray()) {
            refreshStructuredEligibility(analysis, assessment, cache, resume);
            return;
        }
        JsonNode conditions = analysis.path("eligibilityConditions");
        boolean mandatoryGap = false;
        for (JsonNode condition : conditions) {
            if (condition.path("mandatory").asBoolean()
                    && "Missing".equals(condition.path("status").asText())) mandatoryGap = true;
        }
        JsonNode education = analysis.path("sections").path("education");
        List<String> educationGaps = new ArrayList<>();
        education.path("requirements").forEach(requirement -> {
            if (requirement.path("mandatory").asBoolean()
                    && "Missing".equals(requirement.path("status").asText())) {
                educationGaps.add(requirement.path("requirement").asText());
            }
        });
        ((ObjectNode) education).set("mandatoryGaps", objectMapper.valueToTree(educationGaps));
        if (!educationGaps.isEmpty()
                || analysis.path("sections").path("workExperience").path("eligibilityGap").asBoolean()) {
            mandatoryGap = true;
        }
        ((ObjectNode) analysis).put("eligibilityStatus",
                mandatoryGap ? "Mandatory requirement gap identified"
                        : hasInsufficientEvidence(analysis)
                                ? "Review required — evidence is incomplete"
                                : "No confirmed mandatory gap identified");
    }

    private void refreshStructuredEligibility(
            JsonNode analysis,
            JsonNode assessment,
            AnalysisCache cache,
            Resume resume) {
        JsonNode rows = assessment.path("requirements");
        JsonNode extracted = objectMapper.valueToTree(
                        cache.getCompletedSections().get("REQUIREMENTS")).path("eligibilityRequirements");
        if (!extracted.isArray()) {
            throw new ExternalServiceException("Analysis integrity check failed for eligibility requirements.");
        }
        boolean mandatoryNotMatched = false;
        boolean mandatoryInsufficient = false;
        boolean mandatoryPartial = false;
        for (JsonNode requirement : extracted) {
            String requirementText = requirement.path("exactRequirement").asText();
            ObjectNode row = findEligibilityRow(rows, requirementText);
            if (row == null || row.path("mandatory").asBoolean() != requirement.path("mandatory").asBoolean()) {
                        throw new ExternalServiceException("Analysis integrity check failed for eligibility details.");
            }
            String status = assessStructuredRequirement(requirement, resume);
            row.put("requirement", requirementText);
            row.put("mandatory", requirement.path("mandatory").asBoolean());
            row.put("status", status);
            row.put("candidateQualification", candidateQualification(requirement, resume));
            row.put("explanation", switch (status) {
                case "Matched" -> "The recorded candidate information meets this explicitly stated requirement.";
                case "Not matched" -> "The recorded candidate information does not meet this explicitly stated requirement.";
                case "Partially matched" -> "Some related information is present, but employer confirmation is needed.";
                default -> "There is not enough verified information to assess this requirement.";
            });
            row.put("missingInformation", "Insufficient information".equals(status)
                    ? "The resume is missing a directly comparable detail for this requirement." : "");
            row.put("recommendation", "Confirm unclear or equivalent qualifications with the employer.");
            if (requirement.path("mandatory").asBoolean()) {
                        mandatoryNotMatched |= "Not matched".equals(status);
                        mandatoryInsufficient |= "Insufficient information".equals(status);
                        mandatoryPartial |= "Partially matched".equals(status);
            }
        }

        JsonNode cachedConditions = objectMapper.valueToTree(
                        cache.getCompletedSections().get("CANDIDATE_ANALYSIS")).path("eligibilityConditions");
        List<String> expectedRows = new ArrayList<>();
        extracted.forEach(item -> expectedRows.add(item.path("exactRequirement").asText()));
        for (JsonNode condition : cachedConditions) {
            String text = condition.path("condition").asText();
            expectedRows.add(text);
            ObjectNode row = findEligibilityRow(rows, text);
            if (row == null || row.path("mandatory").asBoolean() != condition.path("mandatory").asBoolean()) {
                        throw new ExternalServiceException("Analysis integrity check failed for eligibility conditions.");
            }
            String evidence = condition.path("candidateEvidence").asText();
            String status = "Insufficient information";
            if (!evidence.isBlank() && resumeContains(resume, evidence)) {
                        if ("Met".equalsIgnoreCase(condition.path("assessment").asText())) status = "Matched";
                        if ("Not met".equalsIgnoreCase(condition.path("assessment").asText())) status = "Not matched";
            }
            row.put("status", status);
            row.put("candidateQualification", evidence.isBlank() ? "Not recorded" : evidence);
            if (condition.path("mandatory").asBoolean()) {
                        mandatoryNotMatched |= "Not matched".equals(status);
                        mandatoryInsufficient |= "Insufficient information".equals(status);
                        mandatoryPartial |= "Partially matched".equals(status);
            }
        }
        for (JsonNode row : rows) {
            if (!expectedRows.contains(row.path("requirement").asText())) {
                throw new ExternalServiceException("Analysis contains an unverified eligibility requirement.");
            }
        }
        String status = mandatoryNotMatched ? "Not eligible based on stated requirements"
                        : mandatoryInsufficient ? "Insufficient information"
                        : mandatoryPartial ? "Potentially eligible — confirmation required"
                        : "Eligible based on stated requirements";
        ((ObjectNode) assessment).put("status", status);
        ((ObjectNode) assessment).put("explanation",
                "Eligibility is recalculated from the verified resume and requirements explicitly extracted from the job description. No academic score conversion is assumed.");
        ((ObjectNode) analysis).put("eligibilityStatus", status);
    }

    private ObjectNode findEligibilityRow(JsonNode rows, String requirement) {
        for (JsonNode row : rows) {
            if (requirement.equals(row.path("requirement").asText()) && row.isObject()) {
                        return (ObjectNode) row;
            }
        }
        return null;
    }

    private String assessStructuredRequirement(JsonNode requirement, Resume resume) {
        String type = requirement.path("type").asText();
        List<Resume.Education> education = safe(resume.getEducation());
        Resume.Education first = education.isEmpty() ? null : education.get(0);
        String status = "Insufficient information";
        switch (type) {
            case "DEGREE" -> {
                        String degree = education.stream().map(item -> safe(item.getDegree()))
                                .filter(value -> !value.isBlank()).findFirst().orElse("");
                        if (!degree.isBlank()) {
                            status = matchesAny(degree, requirement.path("degreeLevels")) ? "Matched" : "Not matched";
                        }
            }
            case "BRANCH" -> {
                        String branch = education.stream().map(item -> safe(item.getSpecialization()))
                                .filter(value -> !value.isBlank()).findFirst().orElse("");
                        if (!branch.isBlank()) {
                            status = matchesAny(branch, requirement.path("eligibleBranches")) ? "Matched" : "Not matched";
                        }
            }
            case "GRADUATION_STATUS" -> {
                        String actual = education.stream().map(item -> safe(item.getGraduationStatus()))
                                .filter(value -> !value.isBlank()).findFirst().orElse("");
                        if (!actual.isBlank()) {
                            status = matchesAny(actual, requirement.path("eligibleGraduationStatuses"))
                                    ? "Matched" : "Not matched";
                        }
            }
            case "MINIMUM_SCORE" -> {
                        Resume.Education scored = education.stream()
                                .filter(item -> !safe(item.getAcademicScore()).isBlank())
                                .findFirst().orElse(null);
                        if (scored != null) {
                            String scale = requirement.path("scoreScale").asText();
                            String candidateScale = safe(scored.getGradingScale());
                            double score = parseNumber(scored.getAcademicScore());
                            double minimum = parseNumber(requirement.path("minimumScore").asText());
                            double candidateMaximum = "CGPA_10".equals(candidateScale) ? 10
                                    : "CGPA_4".equals(candidateScale) ? 4
                                    : "PERCENTAGE".equals(candidateScale) ? 100 : -1;
                            double requiredMaximum = parseNumber(requirement.path("gradingMaximum").asText());
                            boolean comparable = ("PERCENTAGE".equals(scale) && "PERCENTAGE".equals(candidateScale))
                                    || ("CGPA".equals(scale) && candidateScale.startsWith("CGPA_")
                                    && requiredMaximum > 0 && candidateMaximum == requiredMaximum);
                            if (comparable && minimum >= 0 && score >= 0) {
                                status = score >= minimum ? "Matched" : "Not matched";
                            }
                        }
            }
            case "GRADUATION_BATCH" -> {
                        String yearText = education.stream().map(item -> safe(item.getGraduationYear()))
                                .filter(value -> !value.isBlank()).findFirst().orElse("");
                        if (!yearText.isBlank()) {
                            double year = parseNumber(yearText);
                            double from = parseNumber(requirement.path("graduationYearFrom").asText());
                            double to = parseNumber(requirement.path("graduationYearTo").asText());
                            if (year > 0 && (from > 0 || to > 0)) {
                                status = (from <= 0 || year >= from) && (to <= 0 || year <= to)
                                        ? "Matched" : "Not matched";
                            }
                        }
            }
            case "BACKLOGS" -> {
                        String backlogText = education.stream().map(item -> safe(item.getActiveBacklogs()))
                                .filter(value -> !value.isBlank()).findFirst().orElse("");
                        if (!backlogText.isBlank()) {
                            double backlogs = parseNumber(backlogText);
                            double maximum = parseNumber(requirement.path("maximumBacklogs").asText());
                            if (backlogs >= 0 && maximum >= 0) {
                                status = backlogs <= maximum ? "Matched" : "Not matched";
                            }
                        }
            }
            case "EXPERIENCE" -> {
                        ExperienceDuration duration = calculateFullTimeExperience(resume);
                        double minimum = parseNumber(requirement.path("minimumExperienceMonths").asText());
                        double maximum = parseNumber(requirement.path("maximumExperienceMonths").asText());
                        if (duration.complete && (minimum >= 0 || maximum >= 0)) {
                            if (maximum >= 0 && duration.months > maximum) {
                                status = "Not matched";
                            } else if (minimum >= 0 && duration.months < minimum) {
                                status = duration.internshipMonths > 0 ? "Partially matched" : "Not matched";
                            } else {
                                status = "Matched";
                            }
                        }
            }
            case "FRESHER" -> {
                        ExperienceDuration duration = calculateFullTimeExperience(resume);
                        String accepted = requirement.path("freshersAccepted").asText();
                        if (duration.complete && duration.months > 0) {
                            status = "Not applicable";
                        } else if (duration.complete && "YES".equals(accepted)) {
                            status = "Matched";
                        } else if (duration.complete && "NO".equals(accepted)) {
                            status = duration.months == 0 ? "Not matched" : "Matched";
                        }
            }
            default -> {
                        return "Insufficient information";
            }
        }
        return status;
    }

    private boolean matchesAny(String candidate, JsonNode options) {
        for (JsonNode option : options) {
            if (containsPhrase(candidate, option.asText())) return true;
        }
        return false;
    }

    private String candidateQualification(JsonNode requirement, Resume resume) {
        List<Resume.Education> education = safe(resume.getEducation());
        Resume.Education item = education.isEmpty() ? null : education.get(0);
        return switch (requirement.path("type").asText()) {
            case "DEGREE" -> item == null ? "No degree recorded" : safe(item.getDegree());
            case "BRANCH" -> item == null ? "No specialization / branch recorded" : safe(item.getSpecialization());
            case "GRADUATION_STATUS" -> item == null
                    ? "Graduation status not recorded" : safe(item.getGraduationStatus());
            case "MINIMUM_SCORE" -> item == null || safe(item.getAcademicScore()).isBlank()
                    ? "No academic score recorded"
                    : safe(item.getAcademicScore()) + " " + safe(item.getGradingScale());
            case "GRADUATION_BATCH" -> item == null
                    ? "No graduation year recorded" : safe(item.getGraduationYear());
            case "BACKLOGS" -> item == null || safe(item.getActiveBacklogs()).isBlank()
                    ? "Not provided" : safe(item.getActiveBacklogs());
            case "EXPERIENCE" -> {
                ExperienceDuration duration = calculateFullTimeExperience(resume);
                yield duration.months + " full-time months; " + duration.internshipMonths + " internship months";
            }
            case "FRESHER" -> calculateFullTimeExperience(resume).months == 0
                    ? "Fresher / no full-time experience recorded" : "Full-time experience recorded";
            default -> "Requires employer clarification";
        };
    }

    private double parseNumber(String value) {
        try {
            return value == null || value.isBlank() ? -1 : Double.parseDouble(value.trim());
        } catch (NumberFormatException ex) {
            return -1;
        }
    }

    private ExperienceDuration calculateFullTimeExperience(Resume resume) {
        List<long[]> fullTimeRanges = new ArrayList<>();
        List<long[]> internshipRanges = new ArrayList<>();
        boolean complete = true;
        for (Resume.WorkExperience item : safe(resume.getWorkExperience())) {
            boolean internship = "INTERNSHIP".equalsIgnoreCase(safe(item.getEmploymentType()))
                            || (safe(item.getEmploymentType()).isBlank()
                            && (safe(item.getRole()) + " " + safe(item.getCompany()))
                            .matches("(?is).*(intern(ship)?|trainee).*"));
            long start = parseYearMonth(item.getStartDate());
            long end = parseYearMonth(item.getEndDate());
            if (start < 0 || end < 0 || end < start) {
                        complete = false;
            } else {
                        (internship ? internshipRanges : fullTimeRanges).add(new long[]{start, end});
            }
        }
        return new ExperienceDuration(mergeMonths(fullTimeRanges), mergeMonths(internshipRanges), complete);
    }

    private long mergeMonths(List<long[]> ranges) {
        ranges.sort(java.util.Comparator.comparingLong(range -> range[0]));
        long months = 0;
        long start = -1;
        long end = -1;
        for (long[] range : ranges) {
            if (start < 0) {
                        start = range[0];
                        end = range[1];
            } else if (range[0] <= end + 1) {
                        end = Math.max(end, range[1]);
            } else {
                        months += end - start + 1;
                        start = range[0];
                        end = range[1];
            }
        }
        return start < 0 ? months : months + end - start + 1;
    }

    private long parseYearMonth(String value) {
        if (value == null || value.isBlank()) return -1;
        if (value.trim().matches("(?i)(present|current|now)")) {
            java.time.YearMonth current = java.time.YearMonth.now();
            return (long) current.getYear() * 12 + current.getMonthValue() - 1;
        }
        java.util.regex.Matcher matcher = java.util.regex.Pattern
                        .compile("^(\\d{4})(?:-(\\d{1,2}))?").matcher(value.trim());
        if (!matcher.find()) return -1;
        int year = Integer.parseInt(matcher.group(1));
        int month = matcher.group(2) == null ? 1 : Integer.parseInt(matcher.group(2));
        return year >= 1900 && month >= 1 && month <= 12 ? (long) year * 12 + month - 1 : -1;
    }

    private record ExperienceDuration(long months, long internshipMonths, boolean complete) { }

    private boolean hasInsufficientEvidence(JsonNode analysis) {
        for (JsonNode requirement : analysis.path("requirements")) {
            if ("Insufficient Evidence".equals(requirement.path("status").asText())) return true;
        }
        for (JsonNode condition : analysis.path("eligibilityConditions")) {
            if ("Insufficient Evidence".equals(condition.path("status").asText())) return true;
        }
        for (JsonNode requirement : analysis.path("sections").path("education").path("requirements")) {
            if ("Insufficient Evidence".equals(requirement.path("status").asText())) return true;
        }
        return false;
    }

    private boolean containsPhrase(String text, String phrase) {
        if (text == null || phrase == null || phrase.isBlank()) return false;
        String normalized = text.toLowerCase(Locale.ROOT);
        String target = phrase.trim().toLowerCase(Locale.ROOT);
        int index = normalized.indexOf(target);
        while (index >= 0) {
            int end = index + target.length();
            boolean left = index == 0 || !Character.isLetterOrDigit(normalized.charAt(index - 1));
            boolean right = end == normalized.length() || !Character.isLetterOrDigit(normalized.charAt(end));
            if (left && right) return true;
            index = normalized.indexOf(target, index + 1);
        }
        return false;
    }

    private <T> List<T> safe(List<T> values) {
        return values == null ? List.of() : values;
    }

    private Integer nullableScore(JsonNode analysis, String name) {
        JsonNode score = analysis.path("sections").path(name).path("score");
        if (score.isNull() || !score.isNumber()) return null;
        int value = score.asInt();
        if (value < 0 || value > 100) {
            throw new ExternalServiceException("Analysis score is outside the valid range.");
        }
        return value;
    }

    private Integer calculateOverall(JsonNode analysis) {
        int[] weights = {45, 25, 20, 10};
        String[] names = {"technicalSkills", "projects", "workExperience", "education"};
        int totalWeight = 0;
        double weightedScore = 0;
        for (int index = 0; index < names.length; index++) {
            Integer score = nullableScore(analysis, names[index]);
            if (score != null) {
                weightedScore += score * weights[index];
                totalWeight += weights[index];
            }
        }
        return totalWeight == 0 ? null : (int) Math.round(weightedScore / totalWeight);
    }

    private Resume findOwnedResume(String userId, String resumeId) {
        return resumeRepository.findByUserIdAndId(userId, resumeId)
                .orElseThrow(() -> new RuntimeException("Resume not found"));
    }

    private String fingerprint(Resume resume) {
        try {
            ObjectNode content = objectMapper.valueToTree(resume);
            content.remove(List.of("_id", "id", "userId", "title", "thumbnailLink", "template",
                    "createdAt", "updatedAt"));
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(objectMapper.writeValueAsBytes(content));
            return java.util.HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException | java.io.IOException ex) {
            throw new IllegalStateException("Could not fingerprint resume content.", ex);
        }
    }

    private String safe(String value) {
        return value == null ? "" : value.trim();
    }
}
