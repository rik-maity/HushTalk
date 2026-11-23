
package com.hushtalk.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

@Configuration
public class WebSocketTaskSchedulerConfig {

    @Bean(name = "webSocketTaskScheduler")
    public ThreadPoolTaskScheduler webSocketTaskScheduler() {

        ThreadPoolTaskScheduler scheduler =
                new ThreadPoolTaskScheduler();

        scheduler.setPoolSize(4);

        scheduler.setThreadNamePrefix("hushtalk-ws-");

        // Remove cancelled tasks from the scheduler queue.
        scheduler.setRemoveOnCancelPolicy(true);

        // Allow running tasks to finish during shutdown.
        scheduler.setWaitForTasksToCompleteOnShutdown(true);

        scheduler.setAwaitTerminationSeconds(5);

        return scheduler;
    }
}
