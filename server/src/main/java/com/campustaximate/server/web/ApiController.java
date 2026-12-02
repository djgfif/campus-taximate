package com.campustaximate.server.web;

import com.campustaximate.server.service.PushService;
import com.campustaximate.server.service.MemberSafetyService;
import com.campustaximate.server.domain.ReportReason;
import org.springframework.web.bind.annotation.PutMapping;
import com.campustaximate.server.service.FareAccuracyService;
import com.campustaximate.server.service.ChangeBus;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import com.campustaximate.matching.Direction;
import com.campustaximate.matching.Gender;
import com.campustaximate.server.common.ApiException;
import com.campustaximate.server.common.AppClock;
import com.campustaximate.server.domain.EndReason;
import com.campustaximate.server.domain.Hub;
import com.campustaximate.server.domain.RequestMode;
import com.campustaximate.server.domain.TimeBasis;
import com.campustaximate.server.domain.Member;
import com.campustaximate.server.domain.RequestStatus;
import com.campustaximate.server.domain.RideRequest;
import com.campustaximate.server.domain.School;
import com.campustaximate.server.domain.Settlement;
import com.campustaximate.server.repository.HubRepository;
import com.campustaximate.server.repository.MemberRepository;
import com.campustaximate.server.repository.RideRequestRepository;
import com.campustaximate.server.route.RouteClient;
import com.campustaximate.server.service.AuthService;
import com.campustaximate.server.service.DataSeeder;
import com.campustaximate.server.service.DemoService;
import com.campustaximate.server.service.RideHistoryService;
import com.campustaximate.server.service.WaitingInsightService;
import com.campustaximate.server.service.LoginTokenService;
import com.campustaximate.server.service.MailService;
import com.campustaximate.server.service.PartyService;
import com.campustaximate.server.service.PaymentService;
import com.campustaximate.server.service.RideRequestService;
import com.campustaximate.server.service.SettlementService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ApiController {

    private static final String SESSION_KEY = LoginTokenFilter.SESSION_KEY;

    private final AuthService auth;
    private final LoginTokenService tokens;
    private final RideRequestService rideRequests;
    private final PartyService parties;
    private final PaymentService payments;
    private final com.campustaximate.server.common.InstantMatchingConfiguration instantSettings;
    private final com.campustaximate.matching.MatchingSettings matchingSettings;
    private final SettlementService settlements;
    private final DemoService demo;
    private final WaitingInsightService insights;
    private final RideHistoryService history;
    private final MailService mail;
    private final MemberRepository members;
    private final HubRepository hubs;
    private final com.campustaximate.server.common.DemoDropoffConfiguration dropoffs;
    private final com.campustaximate.server.repository.SchoolRepository schools;
    private final RideRequestRepository requests;
    private final RouteClient routes;
    private final AppClock clock;
    private final ChangeBus changes;
    private final PushService push;
    private final FareAccuracyService accuracy;
    private final MemberSafetyService safety;
    private final com.campustaximate.server.service.PartyChatService chat;

    @Value("${app.cookie-secure}")
    private boolean secureCookie;

    @Value("${app.payment.flow-version:2}")
    private int paymentFlowVersion;

    @Value("${app.kakao.rest-key:}")
    private String kakaoRestKey;

    public record CodeBody(@Email @NotBlank String email) {
    }

    public record LoginBody(@NotBlank String email, @NotBlank String code) {
    }

    public record SignInBody(@NotBlank String email, @NotBlank String password) {
    }

    public record PasswordBody(@NotBlank @Size(min = 8, max = 64) String password) {
    }

    public record ProfileBody(@NotBlank @Size(max = 20) String nickname, @NotNull Gender gender) {
    }

    public record MeView(long id, String email, String nickname, Gender gender, boolean needsPassword, boolean needsProfile, boolean admin) {
    }

    public record RequestBodyDto(@NotNull Direction direction, Long hubId, Instant windowStart, Instant windowEnd,
                                 Instant arriveBy, @NotBlank @Size(max = 100) String pointName,
                                 @NotNull @DecimalMin("-90") @DecimalMax("90") Double pointLat,
                                 @NotNull @DecimalMin("-180") @DecimalMax("180") Double pointLon, @Size(max = 100) String memo,
                                 RequestMode mode, TimeBasis timeBasis, @Valid OriginBody origin,
                                 List<Long> pointIds, Integer earlyArrivalMinutes) {
        RideRequestService.NewRequest toInput() {
            return new RideRequestService.NewRequest(direction, hubId, windowStart, windowEnd, arriveBy, pointName,
                    pointLat, pointLon, memo, mode, timeBasis,
                    origin == null ? null : new RideRequestService.Origin(origin.lat(), origin.lon(), origin.name()),
                    pointIds, earlyArrivalMinutes);
        }
    }

    public record OriginBody(@NotNull @DecimalMin("-90") @DecimalMax("90") Double lat,
                             @NotNull @DecimalMin("-180") @DecimalMax("180") Double lon,
                             @Size(max = 100) String name) { }

    public record SentBody(@NotNull Integer revision) {
    }

    public record AdvanceBody(@NotNull Integer minutes) {
    }

    public record SampleBody(Integer count) {
    }

    public record RequestView(long id, RequestStatus status, Direction direction, Long hubId, String anchorName,
                              Instant windowStart, Instant windowEnd, Instant arriveBy, Instant resultBy,
                              String pointName, double pointLat, double pointLon, long soloFare, int soloMinutes,
                              String memo, WaitingInsightService.Insight insight,
                              RideHistoryService.Stage stage, Long paid, EndReason endReason,
                              double anchorLat, double anchorLon, Long partyPaid, Integer partySize, Long partyId, List<Long> partyIds, RequestMode mode, TimeBasis timeBasis,
                              Direction displayDirection, Long myShare, Boolean payer) {
        RequestView withPartyIds(List<Long> ids) {
            return new RequestView(id, status, direction, hubId, anchorName, windowStart, windowEnd, arriveBy,
                    resultBy, pointName, pointLat, pointLon, soloFare, soloMinutes, memo, insight, stage, paid,
                    endReason, anchorLat, anchorLon, partyPaid, partySize, partyId, ids.isEmpty() ? partyIds : ids, mode, timeBasis, displayDirection, myShare, payer);
        }

        /** school: 이 요청을 한 회원(로그인한 본인)의 학교. 응답은 트랜잭션 밖에서 만들어 요청의 회원을 지연 로딩할 수 없어 따로 받는다. */
        static RequestView of(RideHistoryService.Entry e, School school) {
            return of(e.request(), null, e.stage(), e.paid(), e.partyPaid(), e.partySize(), school, e.myShare(), e.payer());
        }

        static RequestView of(RideRequest r, WaitingInsightService.Insight insight,
                              RideHistoryService.Stage stage, Long paid, School school) {
            return of(r, insight, stage, paid, null, null, school, null, null);
        }

        private static RequestView of(RideRequest r, WaitingInsightService.Insight insight,
                                      RideHistoryService.Stage stage, Long paid, Long partyPaid, Integer partySize, School school,
                                      Long myShare, Boolean payer) {
            String anchor = r.getHub() != null ? r.getHub().getName() : r.getSchool().getGateName();
            return new RequestView(r.getId(), r.getStatus(), r.getDirection(),
                    r.getHub() == null ? null : r.getHub().getId(), anchor, r.getWindowStart(), r.getWindowEnd(),
                    r.getArriveBy(), r.resultBy(), r.getPointName(), r.getPointLat(), r.getPointLon(),
                    r.getSoloFare(), (r.getSoloSeconds() + 59) / 60, r.getMemo(), insight, stage, paid,
                    r.isNoShow() ? EndReason.NO_SHOW : r.getEndReason(),
                    r.getHub() != null ? r.getHub().getLat() : r.getSchool().getLat(),
                    r.getHub() != null ? r.getHub().getLon() : r.getSchool().getLon(), partyPaid, partySize, r.getParty() == null ? null : r.getParty().getId(),
                    r.getParty() == null ? List.of() : List.of(r.getParty().getId()),r.getMode(),r.getTimeBasis(),
                    // 홈 등교/하교 탭이 쓰는 표시 방향. 규칙은 BoardService.displayDirection 한 곳에만 있다.
                    com.campustaximate.server.service.BoardService.displayDirection(r, school), myShare, payer);
        }
    }

    public record SchoolView(long id, String name, String gateName, double lat, double lon) {
    }

    public record HubView(long id, String name, double lat, double lon) {
    }

    @GetMapping("/config")
    public Map<String, Object> config() {
        // 로그인 화면이 학교 이름과 메일 예시를 보여 줄 수 있게 학교 목록을 함께 준다.
        var schoolList = schools.findAll().stream().sorted(java.util.Comparator.comparing(School::getId))
                .map(s -> Map.of("name", s.getName(), "emailDomain", s.getEmailDomain())).toList();
        return Map.ofEntries(
                Map.entry("demo", demo.enabled()),
                Map.entry("simulatedRoute", routes.simulated()),
                Map.entry("now", clock.now()),
                Map.entry("schools", schoolList),
                Map.entry("paymentFlowVersion", paymentFlowVersion),
                Map.entry("simulatedPayment", payments.simulated()),
                // 화면이 공정 기준(늘어나는 시간 상한, 최소 절약 비율)을 엔진과 같은 값으로 보여 준다.
                Map.entry("rules", Map.of("maxDelayMinutes", matchingSettings.maxDelayMinutes(), "minSavingRate", matchingSettings.minSavingRate())),
                Map.entry("mailEnabled", mail.enabled()),
                Map.entry("placeSearch", kakaoRestKey != null && !kakaoRestKey.trim().isEmpty()),
                Map.entry("sampleDropoffs", dropoffs.getDropoffs()),
                Map.entry("instantMatching", Map.of(
                        "matchMinutes", instantSettings.getInstantMatchMinutes(),
                        "prepMinutes", instantSettings.getInstantPrepMinutes(),
                        "dispatchMinutes", instantSettings.getInstantDispatchMinutes(),
                        "maxWalkSeconds", instantSettings.getInstantMaxWalkSeconds())));
    }

    @PostMapping("/auth/code")
    public Map<String, String> requestCode(@Valid @RequestBody CodeBody body) {
        String code = auth.requestCode(body.email());
        // 시연 서버는 시연 계정에, 그리고 메일을 보낼 수 없을 때는 새로 가입하는 학생에게도 코드를 화면으로 준다.
        // 메일이 설정된 서버에서는 새 학생의 코드는 메일로만 간다.
        boolean showCode = demo.enabled() && (DataSeeder.isSeededDemo(body.email().trim().toLowerCase(Locale.ROOT)) || !mail.enabled());
        return showCode ? Map.of("demoCode", code) : Map.of();
    }

    @PostMapping("/auth/login")
    public void login(@Valid @RequestBody LoginBody body, HttpServletRequest request, HttpServletResponse response) {
        startSession(auth.login(body.email(), body.code()), request, response);
        request.getSession().setAttribute("otpVerified", Boolean.TRUE);
    }

    @PostMapping("/auth/signin")
    public void signIn(@Valid @RequestBody SignInBody body, HttpServletRequest request, HttpServletResponse response) {
        startSession(auth.signIn(body.email(), body.password()), request, response);
    }

    @PostMapping("/auth/password")
    public void password(@Valid @RequestBody PasswordBody body, HttpServletRequest request, HttpServletResponse response, HttpSession session) {
        long id = memberId(session);
        Member member = members.findById(id).orElseThrow(ApiException::unauthorized);
        if (member.hasPassword() && !Boolean.TRUE.equals(session.getAttribute("otpVerified"))) {
            throw ApiException.forbidden("비밀번호를 바꾸려면 메일 코드로 다시 인증해 주세요.");
        }
        auth.setPassword(id, body.password());
        tokens.revokeAll(id);
        startSession(id, request, response);
        request.getSession().removeAttribute("otpVerified");
    }

    private void startSession(long id, HttpServletRequest request, HttpServletResponse response) {
        LoginTokenFilter.tokenOf(request).ifPresent(tokens::revoke);
        HttpSession session = request.getSession();
        request.changeSessionId();
        session.setAttribute(SESSION_KEY, id);
        session.removeAttribute("otpVerified");
        String token = tokens.issue(id);
        session.setAttribute(LoginTokenFilter.TOKEN_KEY, token);
        response.addHeader(HttpHeaders.SET_COOKIE, loginCookie(token, LoginTokenService.VALID).toString());
    }

    @PostMapping("/auth/profile")
    public void profile(@Valid @RequestBody ProfileBody body, HttpSession session) {
        auth.completeProfile(memberId(session), body.nickname(), body.gender());
    }

    @PostMapping("/auth/logout")
    public void logout(HttpServletRequest request, HttpServletResponse response, HttpSession session) {
        LoginTokenFilter.tokenOf(request).or(() -> java.util.Optional.ofNullable((String) session.getAttribute(LoginTokenFilter.TOKEN_KEY))).ifPresent(tokens::revoke);
        endSession(response, session);
    }

    @PostMapping("/auth/logout-all")
    public void logoutAll(HttpServletResponse response, HttpSession session) {
        tokens.revokeAll(memberId(session));
        endSession(response, session);
    }

    private void endSession(HttpServletResponse response, HttpSession session) {
        session.invalidate();
        response.addHeader(HttpHeaders.SET_COOKIE, loginCookie("", Duration.ZERO).toString());
    }

    private ResponseCookie loginCookie(String value, Duration maxAge) {
        return ResponseCookie.from(LoginTokenFilter.COOKIE, value)
                .httpOnly(true)
                .secure(secureCookie)
                .sameSite("Lax")
                .path("/")
                .maxAge(maxAge)
                .build();
    }

    @GetMapping("/me")
    public MeView me(HttpSession session) {
        long id = memberId(session);
        Member member = members.findById(id).orElseThrow(ApiException::unauthorized);
        return new MeView(id, member.getEmail(), member.getNickname(), member.getGender(), !member.hasPassword(), !member.hasProfile(), member.isAdmin());
    }

    /** 내 상태가 바뀌면 신호를 보낸다. 연결이 안 되는 환경에서는 화면이 주기적으로 읽는다. */
    @GetMapping(path = "/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter events(HttpSession session) {
        return changes.subscribe(memberId(session));
    }

    public record PushBody(@NotBlank @Size(max = 500) String endpoint, @NotNull @Valid PushKeys keys) {
    }

    public record PushKeys(@NotBlank @Size(max = 200) String p256dh, @NotBlank @Size(max = 100) String auth) {
    }

    @GetMapping("/push/key")
    public Map<String, Object> pushKey() {
        return push.enabled() ? Map.of("publicKey", push.publicKey()) : Map.of();
    }

    @PostMapping("/push/subscription")
    public void subscribe(@Valid @RequestBody PushBody body, HttpSession session) {
        push.subscribe(memberId(session), body.endpoint(), body.keys().p256dh(), body.keys().auth());
    }

    @DeleteMapping("/push/subscription")
    public void unsubscribe(@Valid @RequestBody PushBody body, HttpSession session) {
        push.unsubscribe(memberId(session), body.endpoint());
    }

    /** 정산이 들어온 일행 전체에서 예상 요금이 15% 이내였던 비율. */
    @GetMapping("/stats/fare-accuracy")
    public FareAccuracyService.Accuracy fareAccuracy() {
        return accuracy.measure();
    }

    /** 화면이 읽는 내 상태. */
    @GetMapping("/state")
    public Map<String, Object> state(HttpSession session) {
        long id = memberId(session);
        Object latest = requests.findFirstByMemberIdOrderByIdDesc(id)
                .<Object>map(r -> RequestView.of(r, insights.of(r.getId()), null, null, mySchool(id))).orElse("");
        return Map.of("now", clock.now(), "latestRequest", latest, "parties", parties.openParties(id),
                "restricted", rideRequests.isRestricted(id),
                "restriction", java.util.Optional.ofNullable(safety.activeRestriction(id)).<Object>map(r -> r).orElse(""),
                "transferRestricted", rideRequests.isTransferRestricted(id),
                "settledParty", java.util.Optional.ofNullable(parties.latestSettled(id)).<Object>map(p -> p).orElse(""));
    }

    @GetMapping("/me/conversations")
    public List<com.campustaximate.server.service.PartyChatService.ConversationView> conversations(HttpSession session) {
        return chat.conversations(memberId(session));
    }

    public record MessageBody(String text, String clientId) { }
    public record ReadBody(long lastId) { }

    /** after: 그 뒤 새 메시지, before: 그 앞 이전 메시지 50개, 둘 다 없으면 최근 50개. */
    @GetMapping("/parties/{partyId}/messages")
    public com.campustaximate.server.service.PartyChatService.ChatView messages(
            @PathVariable long partyId, @RequestParam(required = false) Long after,
            @RequestParam(required = false) Long before, HttpSession session) {
        return chat.read(memberId(session), partyId, after, before);
    }

    @PostMapping("/parties/{partyId}/messages")
    public com.campustaximate.server.service.PartyChatService.MessageView message(
            @PathVariable long partyId, @RequestBody MessageBody body, HttpSession session) {
        return chat.send(memberId(session), partyId, body.text(), body.clientId());
    }

    @PostMapping(value = "/parties/{partyId}/messages/image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public com.campustaximate.server.service.PartyChatService.MessageView imageMessage(
            @PathVariable long partyId, @RequestPart("image") MultipartFile image,
            @RequestParam(required = false) String clientId, HttpSession session) {
        return chat.sendImage(memberId(session), partyId, image, clientId);
    }

    @GetMapping("/parties/{partyId}/messages/{messageId}/image")
    public ResponseEntity<Resource> messageImage(@PathVariable long partyId, @PathVariable long messageId, HttpSession session) {
        var file = chat.image(memberId(session), partyId, messageId);
        return ResponseEntity.ok().header("X-Content-Type-Options", "nosniff").header("Cache-Control", "no-store")
                .contentType(MediaType.parseMediaType(file.contentType())).body(new FileSystemResource(file.path()));
    }

    @PostMapping("/parties/{partyId}/messages/read")
    public Map<String, Long> readMessages(@PathVariable long partyId, @RequestBody ReadBody body, HttpSession session) {
        return Map.of("lastReadId", chat.markRead(memberId(session), partyId, body.lastId()));
    }

    public record ReportBody(@NotNull ReportReason reason, @Size(max = 200) String memo) { }

    @PostMapping("/parties/{partyId}/members/{memberId}/report")
    public void report(@PathVariable long partyId, @PathVariable long memberId,
                       @Valid @RequestBody ReportBody body, HttpSession session) {
        safety.report(memberId(session), memberId, partyId, body.reason(), body.memo());
    }

    @PutMapping("/members/{memberId}/avoid")
    public void avoid(@PathVariable long memberId, HttpSession session) {
        safety.avoid(memberId(session), memberId);
    }

    @DeleteMapping("/members/{memberId}/avoid")
    public void unavoid(@PathVariable long memberId, HttpSession session) {
        safety.unavoid(memberId(session), memberId);
    }

    @GetMapping("/avoids")
    public List<MemberSafetyService.Peer> avoids(HttpSession session) {
        return safety.avoids(memberId(session));
    }

    @GetMapping("/parties/{partyId}/members")
    public List<MemberSafetyService.Peer> partyMembers(
            @PathVariable long partyId, HttpSession session) {
        return safety.peers(memberId(session), partyId);
    }

    @GetMapping("/hubs")
    public List<HubView> hubs(HttpSession session) {
        Member member = members.findById(memberId(session)).orElseThrow(ApiException::unauthorized);
        return hubListOf(member);
    }

    @GetMapping("/school")
    public SchoolView school(HttpSession session) {
        Member member = members.findWithSchoolById(memberId(session)).orElseThrow(ApiException::unauthorized);
        School school = member.getSchool();
        return new SchoolView(school.getId(), school.getName(), school.getGateName(), school.getLat(), school.getLon());
    }

    private List<HubView> hubListOf(Member member) {
        return hubs.findBySchool(member.getSchool().getId()).stream()
                .map((Hub h) -> new HubView(h.getId(), h.getName(), h.getLat(), h.getLon()))
                .toList();
    }

    @PostMapping("/requests")
    public Map<String, Long> createRequest(@Valid @RequestBody RequestBodyDto body, HttpSession session) {
        RideRequest created = rideRequests.create(memberId(session), body.toInput());
        return Map.of("id", created.getId());
    }

    @PostMapping("/requests/preview")
    public RideRequestService.Preview previewRequest(@Valid @RequestBody RequestBodyDto body, HttpSession session) {
        return rideRequests.preview(memberId(session), body.toInput());
    }

    @DeleteMapping("/requests/{id}")
    public void cancelRequest(@PathVariable long id, HttpSession session) {
        rideRequests.cancel(memberId(session), id);
    }

    @GetMapping("/history")
    public List<RequestView> history(HttpSession session) {
        long id = memberId(session);
        School school = mySchool(id);
        return history.of(id).stream()
                .map(e -> RequestView.of(e, school).withPartyIds(safety.partyIds(e.request().getId()))).toList();
    }

    /** 로그인 회원의 학교(학교까지 함께 읽어 트랜잭션 밖에서도 쓸 수 있다). 등교/하교 표시 방향 판정에 쓴다. */
    private School mySchool(long memberId) {
        return members.findWithSchoolById(memberId).map(Member::getSchool).orElse(null);
    }

    @GetMapping("/parties/{id}")
    public PartyService.PartyView party(@PathVariable long id, HttpSession session) {
        return parties.view(memberId(session), id);
    }

    @GetMapping("/parties/{id}/routes")
    public PartyService.RouteView partyRoutes(@PathVariable long id, HttpSession session) {
        return parties.routeView(parties.routePlan(memberId(session), id));
    }

    @PostMapping("/parties/{id}/arrive")
    public void arrive(@PathVariable long id, HttpSession session) {
        parties.arrive(memberId(session), id);
    }

    private final com.campustaximate.server.service.BoardingCodeService boardingCodes;
    public record BoardingCodeBody(String code, int generation) {}
    @GetMapping("/parties/{id}/boarding-code")
    public com.campustaximate.server.service.BoardingCodeService.State boardingState(@PathVariable long id,HttpSession session) {
        return boardingCodes.state(memberId(session),id);
    }
    @PostMapping("/parties/{id}/boarding-code")
    public void boardingCode(@PathVariable long id,@RequestBody BoardingCodeBody body,HttpSession session) {
        boardingCodes.confirm(memberId(session),id,body.code(),body.generation());
    }
    @PostMapping("/parties/{id}/start")
    public void startRide(@PathVariable long id,HttpSession session) { boardingCodes.start(memberId(session),id); }

    @PostMapping("/parties/{id}/boarded")
    public void boarded(@PathVariable long id, HttpSession session) {
        parties.board(memberId(session), id);
    }

    public record ObjectionBody(@NotBlank @Size(max=500) String reason) { }

    public record ConfirmAndPayBody(@NotNull Integer revision, @NotBlank String orderId,
                                    @NotNull Long amount, String paymentKey) { }

    @PostMapping("/parties/{id}/settlement/objections")
    public void objectToFare(@PathVariable long id, @Valid @RequestBody ObjectionBody body, HttpSession session) {
        settlements.objectToFare(memberId(session), id, body.reason());
    }

    @PostMapping("/parties/{id}/settlement/confirm-and-pay")
    public ResponseEntity<SettlementService.ConfirmAndPayView> confirmAndPay(
            @PathVariable long id,
            @Valid @RequestBody ConfirmAndPayBody body,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            HttpSession session) {
        var result = settlements.confirmAndPay(memberId(session), id, body.revision(), body.orderId(),
                body.amount(), body.paymentKey(), idempotencyKey);
        return result.processing() ? ResponseEntity.accepted().body(result) : ResponseEntity.ok(result);
    }

    @GetMapping("/parties/{id}/settlement/preview")
    public List<SettlementService.ShareView> previewSettlement(@PathVariable long id, @RequestParam long amount,
                                                               HttpSession session) {
        return settlements.preview(memberId(session), id, amount);
    }

    @PostMapping(value = "/parties/{id}/settlement", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public void submitSettlement(@PathVariable long id, @RequestParam long amount,
                                 @RequestParam(required = false) String bankName,
                                 @RequestParam(required = false) String accountNumber,
                                 @RequestPart("receipt") MultipartFile receipt, HttpSession session) {
        settlements.submit(memberId(session), id, amount, receipt, bankName, accountNumber);
    }

    @PostMapping(value = "/parties/{id}/settlement/correction", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public void correctSettlement(@PathVariable long id, @RequestParam long amount,
                                  @RequestParam(required = false) String bankName,
                                  @RequestParam(required = false) String accountNumber,
                                  @RequestPart("receipt") MultipartFile receipt, HttpSession session) {
        settlements.correct(memberId(session), id, amount, receipt, bankName, accountNumber);
    }

    @GetMapping("/parties/{id}/receipt")
    public ResponseEntity<Resource> receipt(@PathVariable long id, HttpSession session) {
        Settlement settlement = parties.receiptOf(memberId(session), id);
        if (!settlements.receiptAvailable(settlement)) {
            throw ApiException.notFound("보관 기간이 지나 사진이 삭제됐습니다.");
        }
        String contentType = settlement.getReceiptContentType() == null ? MediaType.APPLICATION_OCTET_STREAM_VALUE : settlement.getReceiptContentType();
        return ResponseEntity.ok()
                .header("X-Content-Type-Options", "nosniff")
                .header("Cache-Control", "no-store")
                .contentType(MediaType.parseMediaType(contentType))
                .body(new FileSystemResource(Path.of(settlement.getReceiptPath())));
    }

    @PostMapping("/transfers/{id}/sent")
    public void sent(@PathVariable long id, @Valid @RequestBody SentBody body, HttpSession session) {
        settlements.markSent(memberId(session), id, body.revision());
    }

    @PostMapping("/transfers/{id}/received")
    public void received(@PathVariable long id, HttpSession session) {
        settlements.markReceived(memberId(session), id);
    }

    private long memberId(HttpSession session) {
        Object id = session.getAttribute(SESSION_KEY);
        if (id == null) {
            throw ApiException.unauthorized();
        }
        return (Long) id;
    }
}
