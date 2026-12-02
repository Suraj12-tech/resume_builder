package in.bushansirgur.resumebuilderapi.document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "cover_letters")
public class CoverLetter {

    @Id
    private String id;

    @Indexed
    private String userId;

    @Indexed
    private String resumeId;

    private String resumeTitle;
    private String companyName;
    private String jobTitle;
    private String jobDescription;
    private String tone;
    private String length;
    private String subject;
    private String body;
    private String geminiModelId;
    private Instant createdAt;
    private Instant updatedAt;
}
