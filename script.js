// Main Application Controller
class BibleQuizApp {
    constructor() {
        this.currentUser = this.loadUserData();
        this.currentPage = 'home';
        this.quizSettings = {};
        this.currentQuiz = null;
        this.questions = [];
        this.verses = [];
        this.devotionals = [];
        this.achievements = [];
        
        this.init();
    }

    init() {
        this.loadData();
        this.setupEventListeners();
        this.setupServiceWorker();
        this.updateOnlineUsers();
        this.setupNavigation();
        this.loadCurrentPage();
        
        // Start periodic updates
        setInterval(() => this.updateOnlineUsers(), 180000); // Every 3 minutes
        setInterval(() => this.updateStreak(), 60000); // Every minute
    }

    loadData() {
        // Load questions from JSON
        fetch('data/questions.json')
            .then(response => response.json())
            .then(data => {
                this.questions = data;
                this.updateStats();
            });

        // Load verses
        fetch('data/verses.json')
            .then(response => response.json())
            .then(data => this.verses = data);

        // Load achievements
        fetch('data/achievements.json')
            .then(response => response.json())
            .then(data => this.achievements = data);
    }

    setupEventListeners() {
        // Night mode toggle
        document.getElementById('nightModeToggle').addEventListener('click', () => this.toggleNightMode());

        // Navigation
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const page = e.target.closest('.nav-link').dataset.page;
                this.navigateTo(page);
            });
        });

        // Quiz setup
        this.setupQuizWizard();
        
        // Quiz controls
        document.getElementById('hintButton')?.addEventListener('click', () => this.showHint());
        document.getElementById('skipButton')?.addEventListener('click', () => this.skipQuestion());
        
        // Flashcard controls
        document.getElementById('flashcard')?.addEventListener('click', (e) => {
            if (!e.target.closest('.btn-mastery') && !e.target.closest('.btn-flip')) {
                this.flipFlashcard();
            }
        });
        
        // Mastery buttons
        document.querySelectorAll('.btn-mastery').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const mastery = e.target.dataset.mastery;
                this.updateCardMastery(mastery);
            });
        });
    }

    setupQuizWizard() {
        let currentStep = 1;
        const steps = document.querySelectorAll('.setup-step');
        const stepIndicators = document.querySelectorAll('.step');
        const prevBtn = document.getElementById('prevStep');
        const nextBtn = document.getElementById('nextStep');
        const startBtn = document.getElementById('startQuiz');

        // Question count selection
        document.querySelectorAll('[data-questions]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.quizSettings.questionCount = parseInt(e.target.dataset.questions);
                this.highlightSelected(e.target, '.option-btn[data-questions]');
                nextBtn.disabled = false;
            });
        });

        // Difficulty selection
        document.querySelectorAll('[data-difficulty]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.quizSettings.difficulty = e.target.dataset.difficulty;
                this.highlightSelected(e.target, '.option-btn[data-difficulty]');
                nextBtn.disabled = false;
            });
        });

        // Topic selection
        document.querySelectorAll('[data-topic]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.quizSettings.topic = e.target.dataset.topic;
                this.highlightSelected(e.target, '.option-btn[data-topic]');
                nextBtn.disabled = false;
            });
        });

        // Mode selection
        document.querySelectorAll('.mode-card').forEach(card => {
            card.addEventListener('click', (e) => {
                this.quizSettings.mode = card.dataset.mode;
                this.highlightSelected(card, '.mode-card');
                startBtn.style.display = 'inline-flex';
                nextBtn.style.display = 'none';
            });
        });

        // Navigation buttons
        nextBtn.addEventListener('click', () => {
            if (currentStep < 4) {
                this.changeStep(currentStep + 1);
                currentStep++;
            }
        });

        prevBtn.addEventListener('click', () => {
            if (currentStep > 1) {
                this.changeStep(currentStep - 1);
                currentStep--;
            }
        });

        startBtn.addEventListener('click', () => this.startQuiz());
    }

    changeStep(step) {
        // Hide all steps
        document.querySelectorAll('.setup-step').forEach(s => s.classList.remove('active'));
        document.querySelectorAll('.step').forEach(s => s.classList.remove('active'));
        
        // Show current step
        document.getElementById(`step${step}`).classList.add('active');
        document.querySelector(`.step[data-step="${step}"]`).classList.add('active');
        
        // Update buttons
        const prevBtn = document.getElementById('prevStep');
        const nextBtn = document.getElementById('nextStep');
        const startBtn = document.getElementById('startQuiz');
        
        prevBtn.disabled = step === 1;
        
        if (step === 4) {
            nextBtn.style.display = 'none';
            startBtn.style.display = this.quizSettings.mode ? 'inline-flex' : 'none';
        } else {
            nextBtn.style.display = 'inline-flex';
            startBtn.style.display = 'none';
        }
    }

    highlightSelected(element, selector) {
        document.querySelectorAll(selector).forEach(el => {
            el.classList.remove('selected');
        });
        element.classList.add('selected');
    }

    startQuiz() {
        // Generate quiz based on settings
        this.currentQuiz = {
            settings: this.quizSettings,
            questions: this.generateQuiz(),
            currentQuestionIndex: 0,
            score: 0,
            startTime: Date.now(),
            hintsUsed: 0,
            correctAnswers: 0
        };

        this.navigateTo('quiz');
        this.displayQuestion();
        this.startTimer();
    }

    generateQuiz() {
        let filteredQuestions = [...this.questions];
        
        // Filter by difficulty
        if (this.quizSettings.difficulty !== 'mixed') {
            filteredQuestions = filteredQuestions.filter(q => 
                q.difficulty === this.quizSettings.difficulty
            );
        }
        
        // Filter by topic
        if (this.quizSettings.topic !== 'random') {
            filteredQuestions = filteredQuestions.filter(q => 
                q.tags.includes(this.quizSettings.topic)
            );
        }
        
        // Shuffle and slice
        return this.shuffleArray(filteredQuestions)
            .slice(0, this.quizSettings.questionCount);
    }

    displayQuestion() {
        if (!this.currentQuiz) return;
        
        const question = this.currentQuiz.questions[this.currentQuiz.currentQuestionIndex];
        const quizPage = document.getElementById('quiz');
        
        // Update question text
        quizPage.querySelector('#questionText').textContent = question.question;
        
        // Update difficulty badge
        const difficultyBadge = quizPage.querySelector('.difficulty-badge');
        difficultyBadge.textContent = question.difficulty.charAt(0).toUpperCase() + question.difficulty.slice(1);
        difficultyBadge.className = `difficulty-badge ${question.difficulty}`;
        
        // Update points
        quizPage.querySelector('.points-value').textContent = `+${question.points} pts`;
        
        // Display choices
        const choicesContainer = quizPage.querySelector('#choicesContainer');
        choicesContainer.innerHTML = '';
        
        // Shuffle choices
        const shuffledChoices = this.shuffleArray([...question.choices]);
        
        shuffledChoices.forEach((choice, index) => {
            const button = document.createElement('button');
            button.className = 'choice-btn';
            button.textContent = choice;
            button.dataset.index = index;
            button.addEventListener('click', (e) => this.checkAnswer(e.target, choice, question));
            choicesContainer.appendChild(button);
        });
        
        // Update progress
        this.updateProgress();
        
        // Reset hints
        this.currentQuiz.currentHints = [...question.hints];
        this.updateHintButton();
    }

    checkAnswer(button, selectedAnswer, question) {
        const isCorrect = selectedAnswer === question.correctAnswer;
        
        // Disable all buttons
        document.querySelectorAll('.choice-btn').forEach(btn => {
            btn.disabled = true;
            if (btn.textContent === question.correctAnswer) {
                btn.classList.add('correct');
            }
            if (btn === button && !isCorrect) {
                btn.classList.add('wrong');
            }
        });
        
        // Update score
        if (isCorrect) {
            this.currentQuiz.score += question.points;
            this.currentQuiz.correctAnswers++;
            this.playSound('correct');
            this.showFeedback(true, question);
        } else {
            this.currentQuiz.score -= question.negativePoints || 0;
            this.playSound('wrong');
            this.showFeedback(false, question, selectedAnswer);
        }
        
        // Update user stats
        this.updateUserStats(isCorrect, question.difficulty);
    }

    showFeedback(isCorrect, question, selectedAnswer = null) {
        const modal = document.getElementById('feedbackModal');
        const correctDiv = document.getElementById('correctFeedback');
        const wrongDiv = document.getElementById('wrongFeedback');
        
        if (isCorrect) {
            correctDiv.style.display = 'block';
            wrongDiv.style.display = 'none';
            correctDiv.querySelector('#verseRef').textContent = question.reference;
            correctDiv.querySelector('#explanationText').textContent = question.explanation || '';
        } else {
            correctDiv.style.display = 'none';
            wrongDiv.style.display = 'block';
            wrongDiv.querySelector('#correctAnswerText').textContent = question.correctAnswer;
            wrongDiv.querySelector('#wrongVerseRef').textContent = question.reference;
            
            // Show explanation for wrong choice if available
            if (question.explanations && question.explanations[selectedAnswer]) {
                wrongDiv.querySelector('#wrongExplanationText').textContent = 
                    question.explanations[selectedAnswer];
            }
        }
        
        modal.style.display = 'block';
        
        // Setup next question button
        const nextBtn = isCorrect ? 
            document.getElementById('nextQuestionBtn') :
            document.getElementById('nextQuestionBtnWrong');
        
        nextBtn.onclick = () => {
            modal.style.display = 'none';
            this.nextQuestion();
        };
    }

    nextQuestion() {
        this.currentQuiz.currentQuestionIndex++;
        
        if (this.currentQuiz.currentQuestionIndex < this.currentQuiz.questions.length) {
            this.displayQuestion();
            this.startTimer();
        } else {
            this.finishQuiz();
        }
    }

    finishQuiz() {
        const quizTime = Date.now() - this.currentQuiz.startTime;
        const minutes = Math.floor(quizTime / 60000);
        const seconds = Math.floor((quizTime % 60000) / 1000);
        
        // Calculate accuracy
        const accuracy = (this.currentQuiz.correctAnswers / this.currentQuiz.questions.length) * 100;
        
        // Update results page
        document.getElementById('scorePercent').textContent = 
            `${Math.round(accuracy)}%`;
        document.getElementById('correctCount').textContent = 
            `${this.currentQuiz.correctAnswers}/${this.currentQuiz.questions.length}`;
        document.getElementById('timeTaken').textContent = 
            `${minutes}:${seconds.toString().padStart(2, '0')}`;
        document.getElementById('totalPoints').textContent = this.currentQuiz.score;
        document.getElementById('accuracy').textContent = `${Math.round(accuracy)}%`;
        
        // Generate AI insights
        this.generateAIInsights();
        
        // Check for achievements
        this.checkAchievements();
        
        // Update leaderboard
        this.updateLeaderboard();
        
        // Navigate to results
        this.navigateTo('results');
    }

    showHint() {
        if (!this.currentQuiz || !this.currentQuiz.currentHints || this.currentQuiz.currentHints.length === 0) {
            return;
        }
        
        const hint = this.currentQuiz.currentHints.shift();
        const hintContainer = document.getElementById('hintContainer');
        const hintText = document.getElementById('hintText');
        
        hintText.textContent = hint;
        hintContainer.style.display = 'block';
        
        // Update hint button
        this.updateHintButton();
        
        // Deduct points for using hint
        this.currentQuiz.score -= 2;
    }

    updateHintButton() {
        const hintButton = document.getElementById('hintButton');
        if (!hintButton || !this.currentQuiz) return;
        
        const hintsLeft = this.currentQuiz.currentHints ? this.currentQuiz.currentHints.length : 0;
        hintButton.innerHTML = `<i class="fas fa-lightbulb"></i> Hint (${hintsLeft} left)`;
        hintButton.disabled = hintsLeft === 0;
    }

    startTimer() {
        if (!this.currentQuiz) return;
        
        const question = this.currentQuiz.questions[this.currentQuiz.currentQuestionIndex];
        const timerSeconds = question.timer || 30;
        let timeLeft = timerSeconds;
        
        const timerCircle = document.querySelector('.timer-progress');
        const timeDisplay = document.getElementById('timeLeft');
        
        // Reset timer
        const circumference = 2 * Math.PI * 20;
        timerCircle.style.strokeDasharray = circumference;
        timerCircle.style.strokeDashoffset = circumference;
        
        const timerInterval = setInterval(() => {
            timeLeft--;
            timeDisplay.textContent = timeLeft;
            
            // Update circle progress
            const offset = circumference - (timeLeft / timerSeconds) * circumference;
            timerCircle.style.strokeDashoffset = offset;
            
            // Color change for low time
            if (timeLeft <= 10) {
                timerCircle.style.stroke = 'var(--danger)';
            } else if (timeLeft <= 20) {
                timerCircle.style.stroke = 'var(--warning)';
            }
            
            if (timeLeft <= 0) {
                clearInterval(timerInterval);
                this.timeUp();
            }
            
            // Store interval ID to clear if question changes
            this.currentQuiz.timerInterval = timerInterval;
        }, 1000);
    }

    timeUp() {
        if (!this.currentQuiz) return;
        
        // Auto-select first choice (or mark as wrong)
        const question = this.currentQuiz.questions[this.currentQuiz.currentQuestionIndex];
        this.showFeedback(false, question, "Time's up!");
    }

    skipQuestion() {
        if (!this.currentQuiz) return;
        
        // Deduct points for skipping
        this.currentQuiz.score -= 5;
        
        // Show correct answer and move on
        const question = this.currentQuiz.questions[this.currentQuiz.currentQuestionIndex];
        this.showFeedback(false, question, "Skipped");
    }

    updateProgress() {
        if (!this.currentQuiz) return;
        
        const progress = ((this.currentQuiz.currentQuestionIndex + 1) / 
            this.currentQuiz.questions.length) * 100;
        
        document.getElementById('quizProgress').style.width = `${progress}%`;
        document.getElementById('currentQuestion').textContent = 
            this.currentQuiz.currentQuestionIndex + 1;
        document.getElementById('totalQuestionsCount').textContent = 
            this.currentQuiz.questions.length;
    }

    // Flashcard functionality
    flipFlashcard() {
        const flashcard = document.getElementById('flashcard');
        flashcard.classList.toggle('flipped');
        this.playSound('flip');
    }

    updateCardMastery(mastery) {
        // Update card mastery in user data
        if (!this.currentUser.flashcards) {
            this.currentUser.flashcards = {};
        }
        
        const currentCard = 1; // This should be the actual card ID
        this.currentUser.flashcards[currentCard] = {
            mastery,
            lastReviewed: new Date().toISOString(),
            nextReview: this.calculateNextReview(mastery)
        };
        
        this.saveUserData();
        this.updateMasteryStats();
        
        // Show next card
        this.nextCard();
    }

    calculateNextReview(mastery) {
        const now = new Date();
        const intervals = {
            'again': 1, // 1 day
            'hard': 3,   // 3 days
            'good': 7,   // 7 days
            'easy': 14   // 14 days
        };
        
        now.setDate(now.getDate() + intervals[mastery]);
        return now.toISOString();
    }

    nextCard() {
        // Implementation for next card navigation
        const currentNum = parseInt(document.getElementById('currentCardNum').textContent);
        const totalCards = parseInt(document.getElementById('totalCards').textContent);
        
        if (currentNum < totalCards) {
            document.getElementById('currentCardNum').textContent = currentNum + 1;
            this.loadFlashcard(currentNum + 1);
        }
    }

    // Navigation and routing
    setupNavigation() {
        // Handle browser back/forward
        window.addEventListener('popstate', (e) => {
            const page = window.location.hash.substring(1) || 'home';
            this.navigateTo(page, false);
        });
    }

    navigateTo(page, pushState = true) {
        // Hide all pages
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        
        // Show target page
        const targetPage = document.getElementById(page);
        if (targetPage) {
            targetPage.classList.add('active');
            
            // Update navigation links
            document.querySelectorAll('.nav-link').forEach(link => {
                link.classList.toggle('active', link.dataset.page === page);
            });
            
            // Update URL
            if (pushState) {
                window.history.pushState({}, '', `#${page}`);
            }
            
            this.currentPage = page;
            this.loadCurrentPage();
        }
    }

    loadCurrentPage() {
        switch (this.currentPage) {
            case 'verse':
                this.loadVerseOfTheDay();
                break;
            case 'dashboard':
                this.loadDashboard();
                break;
            case 'profile':
                this.loadProfile();
                break;
            case 'flashcards':
                this.loadFlashcards();
                break;
        }
    }

    // Verse of the Day
    loadVerseOfTheDay() {
        if (this.verses.length === 0) return;
        
        // Get today's verse (based on date)
        const today = new Date();
        const dayOfYear = Math.floor((today - new Date(today.getFullYear(), 0, 0)) / 86400000);
        const verseIndex = dayOfYear % this.verses.length;
        const verse = this.verses[verseIndex];
        
        // Update DOM
        document.getElementById('verseContent').textContent = `"${verse.text}"`;
        document.getElementById('verseReference').textContent = `${verse.reference} (${verse.version})`;
        document.getElementById('verseExplanation').textContent = verse.explanation;
        document.getElementById('verseDate').textContent = today.toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
        
        // Add to recent verses
        this.addToRecentVerses(verse);
    }

    addToRecentVerses(verse) {
        if (!this.currentUser.recentVerses) {
            this.currentUser.recentVerses = [];
        }
        
        // Remove if already exists
        this.currentUser.recentVerses = this.currentUser.recentVerses.filter(
            v => v.id !== verse.id
        );
        
        // Add to beginning
        this.currentUser.recentVerses.unshift({
            id: verse.id,
            text: verse.text,
            reference: verse.reference,
            date: new Date().toISOString()
        });
        
        // Keep only last 10
        this.currentUser.recentVerses = this.currentUser.recentVerses.slice(0, 10);
        this.saveUserData();
        this.displayRecentVerses();
    }

    displayRecentVerses() {
        const container = document.getElementById('recentVersesList');
        if (!container || !this.currentUser.recentVerses) return;
        
        container.innerHTML = '';
        this.currentUser.recentVerses.forEach(verse => {
            const div = document.createElement('div');
            div.className = 'recent-verse-item';
            div.innerHTML = `
                <p class="verse-text">"${verse.text.substring(0, 100)}..."</p>
                <p class="verse-ref">${verse.reference}</p>
            `;
            div.addEventListener('click', () => this.loadVerse(verse.id));
            container.appendChild(div);
        });
    }

    // AI Insights
    generateAIInsights() {
        if (!this.currentQuiz) return;
        
        const insights = [];
        const missedTopics = new Set();
        
        // Analyze incorrect answers
        this.currentQuiz.questions.forEach((q, index) => {
            // This is where you'd analyze patterns
            // For now, just a simple example
            if (Math.random() > 0.7) { // Simulate some missed questions
                q.tags.forEach(tag => missedTopics.add(tag));
            }
        });
        
        const insightDiv = document.getElementById('aiInsight');
        if (missedTopics.size > 0) {
            insightDiv.querySelector('p').textContent = 
                `Based on your performance, we recommend studying: ${Array.from(missedTopics).join(', ')}.`;
        } else {
            insightDiv.querySelector('p').textContent = 
                "Excellent performance! You demonstrated strong knowledge across all topics.";
        }
    }

    // Achievements
    checkAchievements() {
        if (!this.currentQuiz || !this.achievements) return;
        
        const earnedAchievements = [];
        
        this.achievements.forEach(achievement => {
            if (!this.currentUser.achievements?.includes(achievement.id) && 
                this.checkAchievementCriteria(achievement)) {
                earnedAchievements.push(achievement);
                this.currentUser.achievements = this.currentUser.achievements || [];
                this.currentUser.achievements.push(achievement.id);
            }
        });
        
        if (earnedAchievements.length > 0) {
            this.displayAchievements(earnedAchievements);
            this.saveUserData();
        }
    }

    checkAchievementCriteria(achievement) {
        switch (achievement.criteria.type) {
            case 'score':
                return this.currentQuiz.score >= achievement.criteria.threshold;
            case 'streak':
                return this.currentUser.streak >= achievement.criteria.days;
            case 'accuracy':
                const accuracy = (this.currentQuiz.correctAnswers / this.currentQuiz.questions.length) * 100;
                return accuracy >= achievement.criteria.threshold;
            default:
                return false;
        }
    }

    displayAchievements(achievements) {
        const container = document.getElementById('achievementsGrid');
        if (!container) return;
        
        container.innerHTML = '';
        achievements.forEach(achievement => {
            const badge = document.createElement('div');
            badge.className = `achievement-badge ${achievement.rarity}`;
            badge.innerHTML = `
                <div class="achievement-icon">
                    <i class="${achievement.icon}"></i>
                </div>
                <h4>${achievement.name}</h4>
                <p>${achievement.description}</p>
            `;
            container.appendChild(badge);
        });
        
        // Show achievement notification
        this.showNotification(`🎉 You earned ${achievements.length} new achievement(s)!`);
    }

    // Leaderboard
    updateLeaderboard() {
        // Get existing leaderboard
        let leaderboard = JSON.parse(localStorage.getItem('bibleQuizLeaderboard') || '[]');
        
        // Add current score
        leaderboard.push({
            username: this.currentUser.username,
            score: this.currentQuiz.score,
            date: new Date().toISOString(),
            mode: this.quizSettings.mode,
            topic: this.quizSettings.topic
        });
        
        // Sort by score (descending) and keep top 10
        leaderboard.sort((a, b) => b.score - a.score);
        leaderboard = leaderboard.slice(0, 10);
        
        // Add some dummy users if needed
        if (leaderboard.length < 10) {
            const dummyUsers = this.generateDummyUsers(10 - leaderboard.length);
            leaderboard = leaderboard.concat(dummyUsers);
        }
        
        // Save and display
        localStorage.setItem('bibleQuizLeaderboard', JSON.stringify(leaderboard));
        this.displayLeaderboard(leaderboard);
    }

    generateDummyUsers(count) {
        const names = ['John_D', 'Mary_M', 'Paul_T', 'Ruth_B', 'David_K', 'Sarah_L', 'Peter_J', 'Esther_R'];
        const dummyUsers = [];
        
        for (let i = 0; i < count; i++) {
            dummyUsers.push({
                username: names[Math.floor(Math.random() * names.length)] + (i + 1),
                score: Math.floor(Math.random() * 500) + 100,
                date: new Date(Date.now() - Math.random() * 86400000).toISOString(),
                mode: ['standard', 'timed', 'survival'][Math.floor(Math.random() * 3)],
                topic: ['old-testament', 'new-testament', 'gospels'][Math.floor(Math.random() * 3)],
                isDummy: true
            });
        }
        
        return dummyUsers;
    }

    displayLeaderboard(leaderboard) {
        const table = document.getElementById('leaderboardTable');
        if (!table) return;
        
        table.innerHTML = `
            <thead>
                <tr>
                    <th>Rank</th>
                    <th>Username</th>
                    <th>Score</th>
                    <th>Mode</th>
                    <th>Date</th>
                </tr>
            </thead>
            <tbody>
                ${leaderboard.map((entry, index) => `
                    <tr class="${entry.isDummy ? 'fake-user' : ''} ${entry.username === this.currentUser.username ? 'current-user' : ''}">
                        <td>${index + 1}</td>
                        <td>${entry.username} ${entry.username === this.currentUser.username ? '(You)' : ''}</td>
                        <td>${entry.score}</td>
                        <td>${entry.mode}</td>
                        <td>${new Date(entry.date).toLocaleDateString()}</td>
                    </tr>
                `).join('')}
            </tbody>
        `;
    }

    // User management
    loadUserData() {
        const saved = localStorage.getItem('bibleQuizUser');
        if (saved) {
            return JSON.parse(saved);
        }
        
        // Default user
        return {
            username: 'Guest' + Math.floor(Math.random() * 10000),
            level: 1,
            xp: 0,
            streak: 0,
            lastActive: new Date().toISOString(),
            achievements: [],
            stats: {
                quizzesTaken: 0,
                totalScore: 0,
                averageAccuracy: 0,
                totalTime: 0
            }
        };
    }

    saveUserData() {
        localStorage.setItem('bibleQuizUser', JSON.stringify(this.currentUser));
    }

    updateUserStats(isCorrect, difficulty) {
        if (!this.currentUser.stats) {
            this.currentUser.stats = {
                quizzesTaken: 0,
                totalScore: 0,
                averageAccuracy: 0,
                totalTime: 0,
                byDifficulty: {}
            };
        }
        
        // Update difficulty stats
        if (!this.currentUser.stats.byDifficulty[difficulty]) {
            this.currentUser.stats.byDifficulty[difficulty] = {
                correct: 0,
                total: 0
            };
        }
        
        const diffStats = this.currentUser.stats.byDifficulty[difficulty];
        diffStats.total++;
        if (isCorrect) diffStats.correct++;
        
        this.saveUserData();
    }

    updateStreak() {
        const lastActive = new Date(this.currentUser.lastActive);
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        
        // Check if user was active yesterday
        if (lastActive.toDateString() === yesterday.toDateString()) {
            this.currentUser.streak++;
        } else if (lastActive.toDateString() !== today.toDateString()) {
            this.currentUser.streak = 1;
        }
        
        this.currentUser.lastActive = today.toISOString();
        this.saveUserData();
        
        // Update display
        const streakDisplay = document.getElementById('streakDisplay');
        if (streakDisplay) {
            streakDisplay.innerHTML = `<i class="fas fa-fire"></i> Day ${this.currentUser.streak}`;
        }
    }

    // Dashboard
    loadDashboard() {
        // This would load charts and statistics
        this.createProgressChart();
        this.createTopicMasteryChart();
    }

    createProgressChart() {
        // Example using Chart.js
        const ctx = document.createElement('canvas');
        ctx.id = 'progressChart';
        document.querySelector('#dashboard .container').appendChild(ctx);
        
        new Chart(ctx, {
            type: 'line',
            data: {
                labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                datasets: [{
                    label: 'Daily Score',
                    data: [65, 78, 90, 85, 92, 88, 95],
                    borderColor: 'var(--primary-color)',
                    backgroundColor: 'rgba(74, 111, 165, 0.1)',
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: {
                        position: 'top',
                    }
                }
            }
        });
    }

    // Utilities
    shuffleArray(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }

    updateStats() {
        document.getElementById('totalQuestions').textContent = this.questions.length;
        // Update other stats as needed
    }

    updateOnlineUsers() {
        const onlineCount = document.getElementById('onlineCount');
        if (onlineCount) {
            // Random number between 100-300
            const newCount = Math.floor(Math.random() * 200) + 100;
            onlineCount.textContent = newCount;
        }
    }

    toggleNightMode() {
        const isDark = document.body.getAttribute('data-theme') === 'dark';
        document.body.setAttribute('data-theme', isDark ? 'light' : 'dark');
        
        const icon = document.querySelector('#nightModeToggle i');
        icon.className = isDark ? 'fas fa-moon' : 'fas fa-sun';
        
        // Save preference
        localStorage.setItem('nightMode', !isDark);
    }

    playSound(type) {
        const audio = document.getElementById(`${type}Sound`);
        if (audio) {
            audio.currentTime = 0;
            audio.play().catch(e => console.log('Audio play failed:', e));
        }
    }

    showNotification(message) {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = 'notification';
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: var(--success);
            color: white;
            padding: 1rem 2rem;
            border-radius: var(--border-radius);
            box-shadow: var(--box-shadow);
            z-index: 10000;
            animation: slideIn 0.3s ease;
        `;
        
        document.body.appendChild(notification);
        
        // Remove after 3 seconds
        setTimeout(() => {
            notification.style.animation = 'slideIn 0.3s ease reverse';
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }

    setupServiceWorker() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('service-worker.js')
                .then(registration => {
                    console.log('Service Worker registered:', registration);
                })
                .catch(error => {
                    console.log('Service Worker registration failed:', error);
                });
        }
    }
}

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.app = new BibleQuizApp();
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    
    switch(e.key) {
        case '1':
        case '2':
        case '3':
        case '4':
            // Select answer choices
            const index = parseInt(e.key) - 1;
            const choiceBtns = document.querySelectorAll('.choice-btn');
            if (choiceBtns[index]) {
                choiceBtns[index].click();
            }
            break;
        case ' ':
            // Space to flip flashcard
            if (window.app.currentPage === 'flashcards') {
                document.getElementById('flashcard')?.click();
            }
            break;
        case 'h':
            // Hint
            document.getElementById('hintButton')?.click();
            break;
        case 's':
            // Skip
            document.getElementById('skipButton')?.click();
            break;
        case 'Escape':
            // Close modals
            document.querySelectorAll('.modal').forEach(modal => {
                modal.style.display = 'none';
            });
            break;
    }
});

// Export function for PWA
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('service-worker.js');
    });
} 


